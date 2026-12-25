/**
 * @description IBAN validation, extraction, composition and formatting.
 *
 * An IBAN is `CCkkBBAN`: a two-letter country code, two check digits and a country-specific BBAN. Validation therefore has four independent parts --
 * the country is known, the length and BBAN format match, the national BBAN check (where the country has one) passes, and the whole thing is a valid
 * MOD-97-10 checksum.
 *
 * The API is Effect-native: operations return `Effect`, absent values are `Option`, and the data types are `Schema` classes. Validation is a Schema
 * check that reports every failure as a structured issue, and parsing is a Schema decode from the string form into {@link IBAN}.
 */

import type * as SchemaAST from 'effect/SchemaAST';

import * as Arr from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';
import * as SchemaTransformation from 'effect/SchemaTransformation';
import * as Str from 'effect/String';

import type { CountryDefinition, CountryRegistry } from './country.ts';

import { isValidIBANChecksum, mod9710Iban } from './checksums.ts';
import { CountryCode } from './country.ts';
import { InvalidIBAN } from './errors.ts';
import { defaultCountryRegistry, sliceIdentifierRange } from './registry.ts';

/**
 * @description Options shared by IBAN operations.
 */
export interface IBANOptions {
  /**
   * @description Allow Swiss/Liechtenstein QR-IBANs (default `true`).
   */
  readonly allowQRIBAN?: boolean;
  /**
   * @description Country registry to use instead of the bundled one.
   */
  readonly registry?: CountryRegistry;
}

const allErrors: SchemaAST.ParseOptions = { errors: 'all' };

/**
 * @description The package-wide normalization: strip spaces, dashes and dots, then uppercase. Every IBAN/BBAN entry point applies it before
 * validating, so lowercase, spaced, dashed and dotted forms of the same value behave identically.
 */
const normalizeText = (value: string): string => Str.toUpperCase(Str.replaceAll(/[\s.-]+/g, '')(value));

/**
 * @description The electronic (unspaced, uppercase) form of an IBAN, if the input is a string. IBAN validation is not performed.
 */
const electronicFormat = (iban: Option.Option<string>): Option.Option<string> => Option.map(iban, normalizeText);

const isQRIBANWith = (iban: string): boolean => {
  const countryCode = Str.slice(0, 2)(iban);
  if (countryCode !== 'LI' && countryCode !== 'CH') return false;
  return /^3[0-1][0-9]{3}$/.test(Str.slice(4, 9)(iban));
};

/**
 * @description The parts of an IBAN. Optional parts are `Option`, and `valid` says whether the input passed validation.
 */
export class ExtractIBANResult
  extends /*@__PURE__*/ Schema.Opaque<ExtractIBANResult, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      iban: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.String),
      bban: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.String),
      countryCode: /*@__PURE__*/ Schema.OptionFromNullOr(CountryCode),
      accountNumber: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.String),
      branchIdentifier: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.String),
      bankIdentifier: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.String),
      valid: Schema.Boolean,
    })
  ) {}

/**
 * @description A validated IBAN with its parts. Construct one with {@link parseIBAN}.
 */
export class IBAN
  extends /*@__PURE__*/ Schema.Opaque<IBAN, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      value: Schema.String,
      countryCode: CountryCode,
      checkDigits: Schema.String,
      bban: Schema.String,
      accountNumber: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.String),
      bankIdentifier: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.String),
      branchIdentifier: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.String),
    })
  ) {}

const invalid = (
  value: unknown,
  path: ReadonlyArray<PropertyKey>,
  annotations: Schema.Annotations.Issue,
  options: SchemaAST.ParseOptions
): Schema.FilterIssue => ({ path, issue: new SchemaIssue.InvalidValue(annotations, value, options) });

const IBANProvided = /*@__PURE__*/ Schema.makeFilter<string>(
  (input, _ast, options) => (input === '' ? invalid(input, [], { message: 'No IBAN provided' }, options) : undefined),
  undefined,
  true
);

const IBANCountry = (registry: CountryRegistry) =>
  Schema.makeFilter<string>((input, _ast, options) => {
    const countryCode = Str.slice(0, 2)(input);
    const spec = registry.countries[countryCode];
    return spec !== undefined && spec.bbanRegexp !== undefined && spec.chars !== undefined
      ? undefined
      : invalid(countryCode, ['countryCode'], { message: `Unknown IBAN country "${countryCode}"`, expected: 'a country with IBAN rules' }, options);
  });

const IBANLength = (registry: CountryRegistry) =>
  Schema.makeFilter<string>((input, _ast, options) => {
    const chars = registry.countries[Str.slice(0, 2)(input)]?.chars;
    return chars === undefined || chars === Str.length(input)
      ? undefined
      : invalid(
          input,
          ['value'],
          { message: `Wrong IBAN length: expected ${chars} characters, got ${Str.length(input)}`, expected: `${chars} characters` },
          options
        );
  });

const IBANBbanFormat = (registry: CountryRegistry) =>
  Schema.makeFilter<string>((input, _ast, options) => {
    const spec = registry.countries[Str.slice(0, 2)(input)];
    const bban = Str.slice(4)(input);
    return spec?.bbanRegexp === undefined || new RegExp(spec.bbanRegexp).test(bban)
      ? undefined
      : invalid(bban, ['bban'], { message: 'Wrong BBAN format', expected: spec.bbanRegexp }, options);
  });

const IBANNationalChecksum = (registry: CountryRegistry) =>
  Schema.makeFilter<string>((input, _ast, options) => {
    const spec = registry.countries[Str.slice(0, 2)(input)];
    const bban = Str.slice(4)(input);
    return spec?.bbanValidation === undefined || spec.bbanValidation(normalizeText(bban))
      ? undefined
      : invalid(
          bban,
          ['bban'],
          { message: 'Wrong account, bank or branch checksum', expected: 'a BBAN that satisfies the national check digits' },
          options
        );
  });

const IBANCheckDigits = /*@__PURE__*/ Schema.makeFilter<string>((input, _ast, options) => {
  const checkDigits = Str.slice(2, 4)(input);
  return /^[0-9]{2}$/.test(checkDigits)
    ? undefined
    : invalid(checkDigits, ['checkDigits'], { message: 'Check digits must be two numbers', expected: 'two digits' }, options);
});

const IBANChecksum = /*@__PURE__*/ Schema.makeFilter<string>((input, _ast, options) =>
  isValidIBANChecksum(input) ? undefined : invalid(Str.slice(2, 4)(input), ['checkDigits'], { message: 'Wrong IBAN checksum' }, options)
);

const IBANQRIBAN = (options?: IBANOptions) =>
  Schema.makeFilter<string>((input, _ast, parseOptions) =>
    (options?.allowQRIBAN ?? true) || !isQRIBANWith(input)
      ? undefined
      : invalid(Str.slice(4)(input), ['bban'], { message: 'QR-IBAN is not allowed' }, parseOptions)
  );

const ibanChecks = (options?: IBANOptions): [SchemaAST.Check<string>, ...Array<SchemaAST.Check<string>>] => {
  const registry = options?.registry ?? defaultCountryRegistry;
  return [
    IBANProvided,
    IBANCountry(registry),
    IBANLength(registry),
    IBANBbanFormat(registry),
    IBANNationalChecksum(registry),
    IBANCheckDigits,
    IBANChecksum,
    IBANQRIBAN(options),
  ];
};

const normalizeIBAN = /*@__PURE__*/ SchemaTransformation.transform<string, string>({ decode: normalizeText, encode: value => value });

const toIBAN = (registry: CountryRegistry) =>
  SchemaTransformation.transform<typeof IBAN.Encoded, string>({
    decode: value => {
      const countryCode = Str.slice(0, 2)(value);
      const bban = Str.slice(4)(value);
      const spec = registry.countries[countryCode] ?? {};
      return {
        value,
        countryCode,
        checkDigits: Str.slice(2, 4)(value),
        bban,
        accountNumber: Option.fromNullishOr(spec.accountIdentifier).pipe(
          Option.flatMap(range => sliceIdentifierRange(bban, range)),
          Option.getOrNull
        ),
        bankIdentifier: Option.fromNullishOr(spec.bankIdentifier).pipe(
          Option.flatMap(range => sliceIdentifierRange(bban, range)),
          Option.getOrNull
        ),
        branchIdentifier: Option.fromNullishOr(spec.branchIdentifier).pipe(
          Option.flatMap(range => sliceIdentifierRange(bban, range)),
          Option.getOrNull
        ),
      };
    },
    encode: iban => iban.value,
  });

const IBANFromString = (options?: IBANOptions) =>
  Schema.String.pipe(
    Schema.decodeTo(Schema.String, normalizeIBAN),
    Schema.check(...ibanChecks(options)),
    Schema.decodeTo(IBAN, toIBAN(options?.registry ?? defaultCountryRegistry))
  );

const isValidBBANValue = (countryCode: string, bban: string, registry: CountryRegistry): boolean => {
  const spec = registry.countries[normalizeText(countryCode)];
  const electronic = normalizeText(bban);
  if (spec === undefined || spec.bbanRegexp === undefined || spec.chars === undefined) return false;
  if (spec.chars - 4 !== Str.length(electronic)) return false;
  if (!new RegExp(spec.bbanRegexp).test(electronic)) return false;
  return spec.bbanValidation === undefined || spec.bbanValidation(electronic);
};

/**
 * @description Whether `iban` is fully valid. Input is normalized first (spaces, dashes and dots stripped, uppercased), like every other IBAN entry
 * point. `Option.none()` is simply invalid.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const isValidIBAN = (iban: Option.Option<string>, options?: IBANOptions): Effect.Effect<boolean> =>
  Effect.isSuccess(
    Schema.decodeUnknownEffect(Schema.String.check(...ibanChecks(options)))(iban.pipe(Option.map(normalizeText), Option.getOrUndefined), allErrors)
  );

/**
 * @description Validate an IBAN and return the Schema issue tree when it is not valid, after normalizing the input like {@link isValidIBAN}. The
 * result is always a value, never a failure.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const validateIBAN = (iban: Option.Option<string>, options?: IBANOptions): Effect.Effect<Option.Option<SchemaIssue.Issue>> =>
  Effect.match(
    Schema.decodeEffect(Schema.String.check(...ibanChecks(options)))(
      iban.pipe(
        Option.map(normalizeText),
        Option.getOrElse(() => '')
      ),
      allErrors
    ),
    { onFailure: error => Option.some(error.issue), onSuccess: () => Option.none() }
  );

/**
 * @description Whether `bban` is a valid BBAN for `countryCode`. Both are normalized first (separators stripped, uppercased).
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const isValidBBAN = (
  bban: Option.Option<string>,
  countryCode: Option.Option<string>,
  registry: CountryRegistry = defaultCountryRegistry
): Effect.Effect<boolean> =>
  Option.isNone(bban) || Option.isNone(countryCode)
    ? Effect.succeed(false)
    : Effect.sync(() => isValidBBANValue(countryCode.value, bban.value, registry));

/**
 * @description Whether the country participates in SEPA.
 */
export const isSEPACountry = (countryCode: Option.Option<string>): Effect.Effect<boolean> =>
  Effect.sync(() => Option.exists(countryCode, code => defaultCountryRegistry.countries[normalizeText(code)]?.sepa ?? false));

/**
 * @description Whether the IBAN is a QR-IBAN (Switzerland and Liechtenstein, institution id 30000-31999).
 */
export const isQRIBAN = (iban: Option.Option<string>): Effect.Effect<boolean> =>
  Effect.sync(() => Option.exists(iban, value => isQRIBANWith(normalizeText(value))));

/**
 * @description Parameters for {@link composeIBAN}. Missing values produce `Option.none()`.
 */
export interface ComposeIBANParams {
  readonly countryCode?: string | null;
  readonly bban?: string | null;
}

/**
 * @description Whether a normalized BBAN can be composed for `spec`: both `chars` and `bbanRegexp` are required, like everywhere else.
 */
const canComposeIBAN = (spec: Option.Option<CountryDefinition>, formattedBBAN: string): boolean =>
  Option.exists(
    spec,
    spec =>
      formattedBBAN !== '' &&
      spec.chars !== undefined &&
      spec.chars === formattedBBAN.length + 4 &&
      spec.bbanRegexp !== undefined &&
      new RegExp(spec.bbanRegexp).test(formattedBBAN) &&
      (spec.bbanValidation === undefined || spec.bbanValidation(formattedBBAN))
  );

/**
 * @description Build an IBAN from a country code and BBAN, computing the check digits. Both are normalized first (separators stripped, uppercased).
 * Returns `Option.none()` when the country is unknown or partial, the BBAN is invalid, or the length does not match.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const composeIBAN = (params: ComposeIBANParams, registry: CountryRegistry = defaultCountryRegistry): Effect.Effect<Option.Option<string>> =>
  Effect.sync(() => {
    const countryCode = params.countryCode === null || params.countryCode === undefined ? undefined : normalizeText(params.countryCode);
    const formattedBBAN = Option.fromNullishOr(params.bban).pipe(
      electronicFormat,
      Option.getOrElse(() => '')
    );
    const spec = countryCode === undefined ? undefined : registry.countries[countryCode];
    if (!canComposeIBAN(Option.fromUndefinedOr(spec), formattedBBAN)) return Option.none();
    return Option.map(mod9710Iban(`${countryCode}00${formattedBBAN}`), checksum => countryCode + Str.slice(-2)(`0${98 - checksum}`) + formattedBBAN);
  });

/**
 * @description The electronic (unspaced, uppercase) form of an IBAN. `Option.none()` when the input is not a string. IBAN validation is not
 * performed.
 */
export const electronicFormatIBAN = (iban: Option.Option<string>): Effect.Effect<Option.Option<string>> => Effect.sync(() => electronicFormat(iban));

/**
 * @description Group an IBAN in blocks of four, separated by `separator` (default a space). `Option.none()` when the input is absent.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const friendlyFormatIBAN = (iban: Option.Option<string>, separator = ' '): Effect.Effect<Option.Option<string>> =>
  Effect.sync(() =>
    iban.pipe(
      electronicFormat,
      Option.map(electronic => {
        const groups: Array<string> = [];
        for (let index = 0; index < Str.length(electronic); index += 4) {
          groups.push(Str.slice(index, index + 4)(electronic));
        }
        return Arr.join(separator)(groups);
      })
    )
  );

const decodeExtractIBANResult = /*@__PURE__*/ Schema.decodeEffect(ExtractIBANResult);

/**
 * @description Split an IBAN into country code, BBAN and the country's bank/branch/account identifiers. Input is normalized first (spaces, dashes and
 * dots stripped, uppercased). Invalid IBANs come back with `valid: false` and no identifiers.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const extractIBAN = (input: Option.Option<string>, options?: IBANOptions): Effect.Effect<ExtractIBANResult> =>
  Schema.decodeUnknownEffect(IBANFromString(options))(Option.getOrUndefined(input), allErrors).pipe(
    Effect.match({
      onFailure: () => ({
        iban: electronicFormat(input).pipe(Option.getOrNull),
        bban: null,
        countryCode: null,
        accountNumber: null,
        branchIdentifier: null,
        bankIdentifier: null,
        valid: false,
      }),
      onSuccess: iban => ({
        iban: iban.value,
        bban: iban.bban,
        countryCode: iban.countryCode,
        accountNumber: Option.getOrNull(iban.accountNumber),
        branchIdentifier: Option.getOrNull(iban.branchIdentifier),
        bankIdentifier: Option.getOrNull(iban.bankIdentifier),
        valid: true,
      }),
    }),
    // The fields come from an already-decoded IBAN, so a failure here is a defect, not a user error.
    Effect.flatMap(a => decodeExtractIBANResult(a)),
    Effect.orDie
  );

/**
 * @description Validate an IBAN (after normalizing it like {@link extractIBAN}) and return it as an {@link IBAN}, or fail with {@link InvalidIBAN}
 * carrying the Schema issue tree.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const parseIBAN = (input: string, options?: IBANOptions): Effect.Effect<IBAN, InvalidIBAN> =>
  Effect.mapError(Schema.decodeEffect(IBANFromString(options))(input, allErrors), error => InvalidIBAN.make({ input, issue: error.issue }));
