import type { SchemaAST } from 'effect';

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
import { Effect, Option, Schema, SchemaIssue, SchemaTransformation } from 'effect';
import * as Str from 'effect/String';

import type { CountryRegistry } from './country.ts';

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
 * @description The electronic (unspaced, uppercase) form of an IBAN, if the input is a string. IBAN validation is not performed.
 */
const electronicFormat = (iban: Option.Option<string>): Option.Option<string> =>
  Option.map(iban, value => Str.toUpperCase(Str.replaceAll(/[- ]/g, '')(value)));

const isQRIBANWith = (iban: string): boolean => {
  const countryCode = Str.slice(0, 2)(iban);
  if (countryCode !== 'LI' && countryCode !== 'CH') return false;
  return /^3[0-1][0-9]{3}$/.test(Str.slice(4, 9)(iban));
};

/**
 * @description The parts of an IBAN. Optional parts are `Option`, and `valid` says whether the input passed validation.
 */
export class ExtractIBANResult extends Schema.Class<ExtractIBANResult, { readonly brand: unique symbol }>('ExtractIBANResult')({
  iban: Schema.OptionFromNullOr(Schema.String),
  bban: Schema.OptionFromNullOr(Schema.String),
  countryCode: Schema.OptionFromNullOr(CountryCode),
  accountNumber: Schema.OptionFromNullOr(Schema.String),
  branchIdentifier: Schema.OptionFromNullOr(Schema.String),
  bankIdentifier: Schema.OptionFromNullOr(Schema.String),
  valid: Schema.Boolean,
}) {}

/**
 * @description A validated IBAN with its parts. Construct one with {@link parseIBAN}.
 */
export class IBAN extends Schema.Class<IBAN, { readonly brand: unique symbol }>('IBAN')({
  value: Schema.String,
  countryCode: CountryCode,
  checkDigits: Schema.String,
  bban: Schema.String,
  accountNumber: Schema.OptionFromNullOr(Schema.String),
  bankIdentifier: Schema.OptionFromNullOr(Schema.String),
  branchIdentifier: Schema.OptionFromNullOr(Schema.String),
}) {}

const invalid = (
  value: unknown,
  path: ReadonlyArray<PropertyKey>,
  annotations: Schema.Annotations.Issue,
  options: SchemaAST.ParseOptions
): Schema.FilterIssue => ({ path, issue: new SchemaIssue.InvalidValue(annotations, value, options) });

const IBANProvided = Schema.makeFilter<string>(
  (input, _ast, options) => (input === '' ? invalid(input, [], { message: 'No IBAN provided' }, options) : undefined),
  undefined,
  true
);

const IBANCountry = (registry: CountryRegistry) =>
  Schema.makeFilter<string>((input, _ast, options) => {
    const countryCode = Str.slice(0, 2)(input);
    const spec = registry.countries[countryCode];
    return spec !== undefined && (spec.bbanRegexp !== undefined || spec.chars !== undefined)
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
    return spec?.bbanValidation === undefined || spec.bbanValidation(Str.replaceAll(/[\s.]+/g, '')(bban))
      ? undefined
      : invalid(
          bban,
          ['bban'],
          { message: 'Wrong account, bank or branch checksum', expected: 'a BBAN that satisfies the national check digits' },
          options
        );
  });

const IBANCheckDigits = Schema.makeFilter<string>((input, _ast, options) => {
  const checkDigits = Str.slice(2, 4)(input);
  return /^[0-9]{2}$/.test(checkDigits)
    ? undefined
    : invalid(checkDigits, ['checkDigits'], { message: 'Check digits must be two numbers', expected: 'two digits' }, options);
});

const IBANChecksum = Schema.makeFilter<string>((input, _ast, options) =>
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

const normalizeIBAN = SchemaTransformation.transform<string, string>({
  decode: input => Str.toUpperCase(Str.replaceAll(/[- ]/g, '')(input)),
  encode: value => value,
});

const toIBAN = (registry: CountryRegistry) =>
  SchemaTransformation.transform<Schema.Codec.Encoded<typeof IBAN>, string>({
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
          Option.flatMap(range => sliceIdentifierRange(value, range)),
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

const BBANChecks = (countryCode: string, registry: CountryRegistry) =>
  Schema.makeFilter<string>((bban, _ast, parseOptions) => {
    const issue = (value: unknown, annotations: Schema.Annotations.Issue): Schema.FilterIssue => ({
      path: [],
      issue: new SchemaIssue.InvalidValue(annotations, value, parseOptions),
    });

    const spec = registry.countries[countryCode];
    if (spec === undefined || spec.bbanRegexp === undefined || spec.chars === undefined) {
      return issue(countryCode, { message: `Unknown BBAN country "${countryCode}"`, expected: 'a country with BBAN rules' });
    }

    const issues: Array<Schema.FilterIssue> = [];
    if (spec.chars - 4 !== Str.length(bban)) {
      issues.push(
        issue(bban, {
          message: `Wrong BBAN length: expected ${spec.chars - 4} characters, got ${Str.length(bban)}`,
          expected: `${spec.chars - 4} characters`,
        })
      );
    }
    if (!new RegExp(spec.bbanRegexp).test(bban)) {
      issues.push(issue(bban, { message: 'Wrong BBAN format', expected: spec.bbanRegexp }));
    }
    if (spec.bbanValidation !== undefined && !spec.bbanValidation(Str.replaceAll(/[\s.]+/g, '')(bban))) {
      issues.push(issue(bban, { message: 'Wrong account, bank or branch checksum', expected: 'a BBAN that satisfies the national check digits' }));
    }
    return issues;
  });

/**
 * @description Whether `iban` is fully valid. Spaces and dashes are not accepted here; use {@link electronicFormatIBAN} first. `Option.none()` is
 * simply invalid.
 */
export const isValidIBAN = (iban: Option.Option<string>, options?: IBANOptions): Effect.Effect<boolean> =>
  Effect.isSuccess(Schema.decodeUnknownEffect(Schema.String.check(...ibanChecks(options)))(Option.getOrUndefined(iban), allErrors));

/**
 * @description Validate an IBAN and return the Schema issue tree when it is not valid. The result is always a value, never a failure.
 */
export const validateIBAN = (iban: Option.Option<string>, options?: IBANOptions): Effect.Effect<Option.Option<SchemaIssue.Issue>> =>
  Effect.match(Schema.decodeUnknownEffect(Schema.String.check(...ibanChecks(options)))(Option.getOrUndefined(iban), allErrors), {
    onFailure: error => Option.some(error.issue),
    onSuccess: () => Option.none(),
  });

/**
 * @description Whether `bban` is a valid BBAN for `countryCode`.
 */
export const isValidBBAN = (bban: Option.Option<string>, countryCode: Option.Option<string>, registry?: CountryRegistry): Effect.Effect<boolean> =>
  Option.isNone(bban) || Option.isNone(countryCode)
    ? Effect.succeed(false)
    : Effect.isSuccess(
        Schema.decodeEffect(Schema.String.check(BBANChecks(countryCode.value, registry ?? defaultCountryRegistry)))(bban.value, allErrors)
      );

/**
 * @description Whether the country participates in SEPA.
 */
export const isSEPACountry = (countryCode: Option.Option<string>): Effect.Effect<boolean> =>
  Effect.sync(() => Option.exists(countryCode, code => defaultCountryRegistry.countries[code]?.sepa ?? false));

/**
 * @description Whether the IBAN is a QR-IBAN (Switzerland and Liechtenstein, institution id 30000-31999).
 */
export const isQRIBAN = (iban: Option.Option<string>): Effect.Effect<boolean> => Effect.sync(() => Option.exists(iban, isQRIBANWith));

/**
 * @description Parameters for {@link composeIBAN}. Missing values produce `Option.none()`.
 */
export interface ComposeIBANParams {
  readonly countryCode?: string | null;
  readonly bban?: string | null;
}

/**
 * @description Build an IBAN from a country code and BBAN, computing the check digits. Returns `Option.none()` when the country is unknown, the BBAN
 * is invalid, or the length does not match the country's specification.
 */
export const composeIBAN = (params: ComposeIBANParams, registry: CountryRegistry = defaultCountryRegistry): Effect.Effect<Option.Option<string>> =>
  Effect.sync(() => {
    const countryCode = params.countryCode;
    if (countryCode === undefined || countryCode === null) return Option.none();
    const formattedBBAN = Option.getOrElse(electronicFormat(Option.fromNullishOr(params.bban)), () => '');
    const spec = registry.countries[countryCode];
    if (
      formattedBBAN === '' ||
      spec === undefined ||
      !spec.chars ||
      spec.chars !== formattedBBAN.length + 4 ||
      !spec.bbanRegexp ||
      !new RegExp(spec.bbanRegexp).test(formattedBBAN)
    )
      return Option.none();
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
export const friendlyFormatIBAN = (iban: Option.Option<string>, separator?: string): Effect.Effect<Option.Option<string>> =>
  Effect.sync(() => Option.map(electronicFormat(iban), electronic => Str.replaceAll(/(.{4})(?!$)/g, `$1${separator ?? ' '}`)(electronic)));

/**
 * @description Split an IBAN into country code, BBAN and the country's bank/branch/account identifiers. Spaces and dashes are removed first. Invalid
 * IBANs come back with `valid: false` and no identifiers.
 */
export const extractIBAN = (input: Option.Option<string>, options?: IBANOptions): Effect.Effect<ExtractIBANResult> =>
  Effect.match(Schema.decodeUnknownEffect(IBANFromString(options))(Option.getOrUndefined(input), allErrors), {
    onFailure: () =>
      new ExtractIBANResult({
        iban: electronicFormat(input),
        bban: Option.none(),
        countryCode: Option.none(),
        accountNumber: Option.none(),
        branchIdentifier: Option.none(),
        bankIdentifier: Option.none(),
        valid: false,
      }),
    onSuccess: iban =>
      new ExtractIBANResult({
        iban: Option.some(iban.value),
        bban: Option.some(iban.bban),
        countryCode: Option.some(iban.countryCode),
        accountNumber: iban.accountNumber,
        branchIdentifier: iban.branchIdentifier,
        bankIdentifier: iban.bankIdentifier,
        valid: true,
      }),
  });

/**
 * @description Validate an IBAN and return it as an {@link IBAN}, or fail with {@link InvalidIBAN} carrying the Schema issue tree.
 */
export const parseIBAN = (input: string, options?: IBANOptions): Effect.Effect<IBAN, InvalidIBAN> =>
  Effect.mapError(Schema.decodeEffect(IBANFromString(options))(input, allErrors), error => new InvalidIBAN({ input, issue: error.issue }));
