import type * as SchemaAST from 'effect/SchemaAST';

import * as DateTime from 'effect/DateTime';
import * as Effect from 'effect/Effect';
import * as Number from 'effect/Number';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';
import * as SchemaTransformation from 'effect/SchemaTransformation';
import * as String from 'effect/String';

/**
 * @description Base year added to two-digit CODA years. The standard does not define the century, so this is an application choice.
 */
export const DEFAULT_YEAR_BASE = 2000;

const formatter = /*@__PURE__*/ SchemaIssue.makeFormatterDefault();

/**
 * @description Renders a schema issue as a plain message.
 */
export const formatIssue = (issue: SchemaIssue.Issue): string => formatter(issue);

// The curried overloads pass their options argument through unchecked at runtime: every `ParseOptions` field is optional, so an object (or
// `undefined`) already satisfies the type, and the public overloads are what fix a caller's argument to that shape.
const isParseOptions = (value: unknown): value is SchemaAST.ParseOptions | undefined => value === undefined || Predicate.isObject(value);

// `Schema.isSchema` narrows to the bare `Top` schema, whose service requirement is `unknown`; the three-argument overload only admits a
// decoder, whose services are `never`, so this guard names that contract directly.
const isDecoderSchema = (value: unknown): value is Schema.ConstraintDecoder<unknown> => Schema.isSchema(value);

/**
 * @description Decodes a value with a schema and returns either the decoded value or its formatted message.
 */
export function decodeField<S extends Schema.ConstraintDecoder<unknown>>(
  value: unknown,
  options?: SchemaAST.ParseOptions
): (schema: S) => Result.Result<S['Type'], string>;
export function decodeField<S extends Schema.ConstraintDecoder<unknown>>(
  schema: S,
  value: unknown,
  options?: SchemaAST.ParseOptions
): Result.Result<S['Type'], string>;
export function decodeField(
  schemaOrValue: unknown,
  valueOrOptions?: unknown,
  maybeOptions?: SchemaAST.ParseOptions
): Result.Result<unknown, string> | ((schema: Schema.ConstraintDecoder<unknown>) => Result.Result<unknown, string>) {
  if (isDecoderSchema(schemaOrValue)) {
    const parsed = Schema.decodeUnknownResult(schemaOrValue)(valueOrOptions, maybeOptions);
    return Result.isFailure(parsed) ? Result.fail(formatIssue(parsed.failure.issue)) : Result.succeed(parsed.success);
  }
  const value = schemaOrValue;
  const options = isParseOptions(valueOrOptions) ? valueOrOptions : undefined;
  return schema => decodeField(schema, value, options);
}

const invalid = (message: string, value: unknown, options: SchemaAST.ParseOptions) =>
  Effect.fail(new SchemaIssue.InvalidValue({ message }, value, options));

/**
 * @description Strict digit field decoder. A non-digit value fails decoding instead of coercing to a number.
 */
export const DigitText = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.check(/*@__PURE__*/ Schema.isPattern(/^\d+$/, { message: 'must contain digits only' }))
);

/**
 * @description Strict digit field decoder, decoded to a number.
 */
export const Digits = /*@__PURE__*/ DigitText.pipe(/*@__PURE__*/ Schema.decodeTo(Schema.Int, SchemaTransformation.numberFromString));

/**
 * @description Strict 15-digit amount decoder: 12 integer digits and 3 decimals, returned as integer thousandths.
 */
export const AmountDigits = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.check(/*@__PURE__*/ Schema.isPattern(/^\d{15}$/, { message: 'must be 15 digits (12 digits and 3 decimals)' })),
  /*@__PURE__*/ Schema.decodeTo(Schema.Int, SchemaTransformation.numberFromString)
);

/**
 * @description CODA debit/credit flag: `0` is credit, `1` is debit.
 */
export const CodaSignDigit = /*@__PURE__*/ Schema.Literals(['0', '1']).pipe(
  /*@__PURE__*/ Schema.decodeTo(
    /*@__PURE__*/ Schema.Literals(['credit', 'debit']),
    /*@__PURE__*/ SchemaTransformation.transform({
      decode: (digit: '0' | '1'): 'credit' | 'debit' => (digit === '0' ? 'credit' : 'debit'),
      encode: (sign: 'credit' | 'debit'): '0' | '1' => (sign === 'credit' ? '0' : '1'),
    })
  )
);

/**
 * @description CODA account structure digit, decoded to its numeric structure.
 */
export const AccountStructure = /*@__PURE__*/ Schema.Literals(['0', '1', '2', '3']).pipe(
  /*@__PURE__*/ Schema.decodeTo(
    /*@__PURE__*/ Schema.Literals([0, 1, 2, 3]),
    /*@__PURE__*/ SchemaTransformation.transform({
      decode: (digit: '0' | '1' | '2' | '3'): 0 | 1 | 2 | 3 => {
        switch (digit) {
          case '0':
            return 0;
          case '1':
            return 1;
          case '2':
            return 2;
          default:
            return 3;
        }
      },
      encode: (structure: 0 | 1 | 2 | 3): '0' | '1' | '2' | '3' => {
        switch (structure) {
          case 0:
            return '0';
          case 1:
            return '1';
          case 2:
            return '2';
          default:
            return '3';
        }
      },
    })
  )
);

/**
 * @description Three-digit structured communication format code.
 */
export const CommunicationFormat = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.check(/*@__PURE__*/ Schema.isPattern(/^\d{3}$/, { message: 'must be a 3-digit code' }))
);

/**
 * @description Three-letter ISO currency code.
 */
export const Currency = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.check(/*@__PURE__*/ Schema.isPattern(/^[A-Z]{3}$/, { message: 'must be a 3-letter ISO currency code' }))
);

/**
 * @description Two-letter ISO country code.
 */
export const Country = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.check(/*@__PURE__*/ Schema.isPattern(/^[A-Z]{2}$/, { message: 'must be a 2-letter ISO country code' }))
);

/**
 * @description Twelve-digit Belgian account number.
 */
export const BelgianAccountNumber = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.check(/*@__PURE__*/ Schema.isPattern(/^\d{12}$/, { message: 'must be a 12-digit Belgian account number' }))
);

/**
 * @description CODA minimum flag: `1` means the minimum applies, `2` means it does not.
 */
export const MinimumFlag = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.check(/*@__PURE__*/ Schema.isPattern(/^[12]$/, { message: 'must be 1 (minimum applicable) or 2 (minimum not applicable)' })),
  /*@__PURE__*/ Schema.decodeTo(
    Schema.Boolean,
    /*@__PURE__*/ SchemaTransformation.transform({
      decode: (value: string): boolean => value === '1',
      encode: (value: boolean): string => (value ? '1' : '2'),
    })
  )
);

/**
 * @description HHMM time, normalised to `HH:MM`.
 */
export const Time = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.decodeTo(
    Schema.String,
    /*@__PURE__*/ SchemaTransformation.transformEffect({
      decode: (value: string, options: SchemaAST.ParseOptions) => {
        if (!/^\d{4}$/.test(value)) return invalid('must be a HHMM time', value, options);

        const hours = Option.getOrThrow(Number.parse(String.slice(0, 2)(value)));
        const minutes = Option.getOrThrow(Number.parse(String.slice(2, 4)(value)));
        if (hours > 23 || minutes > 59) return invalid('must be a valid HHMM time', value, options);

        return Effect.succeed(`${String.slice(0, 2)(value)}:${String.slice(2, 4)(value)}`);
      },
      encode: (value, options) => Effect.fail(new SchemaIssue.Forbidden({ message: 'Encoding is not supported' }, value, options)),
    })
  )
);

/**
 * @description DDMMYY date, expanded with `yearBase` and normalised to `YYYY-MM-DD`.
 */
export const CodaDate = (yearBase: number) =>
  Schema.String.pipe(
    Schema.decodeTo(
      Schema.String,
      SchemaTransformation.transformEffect({
        decode: (value: string, options: SchemaAST.ParseOptions) => {
          const parsed = parseCodaDate(value, yearBase);
          return Result.isSuccess(parsed)
            ? Effect.succeed(parsed.success)
            : invalid(parsed.failure === 'format' ? 'must be a DDMMYY date' : 'is not a valid DDMMYY date', value, options);
        },
        encode: (value, options) => Effect.fail(new SchemaIssue.Forbidden({ message: 'Encoding is not supported' }, value, options)),
      })
    )
  );

/**
 * @description Shared fixed-width field helpers for the record parser and the structured-communication decoder.
 */

/**
 * @description Slices a 1-based, inclusive field range out of a fixed-width CODA payload.
 */
export function at(start: number, end?: number): (line: string) => string;
export function at(line: string, start: number, end?: number): string;
export function at(lineOrStart: string | number, startOrEnd?: number, maybeEnd?: number): string | ((line: string) => string) {
  if (typeof lineOrStart === 'number') {
    const start = lineOrStart;
    return line => at(line, start, startOrEnd ?? start);
  }
  const start = Option.fromUndefinedOr(startOrEnd).pipe(Option.getOrThrow);
  return String.slice(start - 1, maybeEnd ?? start)(lineOrStart);
}

/**
 * @description Same as {@link at}, with surrounding blanks removed.
 */
export function text(start: number, end?: number): (line: string) => string;
export function text(line: string, start: number, end?: number): string;
export function text(lineOrStart: string | number, startOrEnd?: number, maybeEnd?: number): string | ((line: string) => string) {
  if (typeof lineOrStart === 'number') {
    const start = lineOrStart;
    return line => text(line, start, startOrEnd ?? start);
  }
  return String.trim(at(lineOrStart, Option.fromUndefinedOr(startOrEnd).pipe(Option.getOrThrow), maybeEnd));
}

export type CodaDateResult = Result.Result<string, 'format' | 'calendar'>;

/**
 * @description Parses a DDMMYY field, expanding the century with `yearBase`.
 */
export function parseCodaDate(yearBase: number): (value: string) => CodaDateResult;
export function parseCodaDate(value: string, yearBase: number): CodaDateResult;
export function parseCodaDate(valueOrYearBase: string | number, maybeYearBase?: number): CodaDateResult | ((value: string) => CodaDateResult) {
  if (typeof valueOrYearBase === 'number') {
    const yearBase = valueOrYearBase;
    return value => parseCodaDate(value, yearBase);
  }
  const value = valueOrYearBase;
  const yearBase = Option.fromUndefinedOr(maybeYearBase).pipe(Option.getOrThrow);
  if (!/^\d{6}$/.test(value)) return Result.fail('format');

  const day = Option.getOrThrow(Number.parse(String.slice(0, 2)(value)));
  const month = Option.getOrThrow(Number.parse(String.slice(2, 4)(value)));
  const year = Option.getOrThrow(Number.parse(String.slice(4, 6)(value)));

  const fullYear = yearBase + year;
  const date = DateTime.make({ year: fullYear, month, day });
  if (Option.isNone(date)) return Result.fail('calendar');

  const parts = date.value.pipe(DateTime.toParts);
  if (parts.year !== fullYear || parts.month !== month || parts.day !== day) return Result.fail('calendar');

  return date.value.pipe(DateTime.formatIsoDate, Result.succeed);
}
