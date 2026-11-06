import type { SchemaAST } from 'effect';

import { DateTime, Effect, Number, Option, Result, Schema, SchemaIssue, SchemaTransformation, String } from 'effect';

/**
 * @description Base year added to two-digit CODA years. The standard does not define the century, so this is an application choice.
 */
export const DEFAULT_YEAR_BASE = 2000;

const formatter = SchemaIssue.makeFormatterDefault();

/**
 * @description Renders a schema issue as a plain message.
 */
export const formatIssue = (issue: SchemaIssue.Issue): string => formatter(issue);

/**
 * @description Decodes a value with a schema and returns either the decoded value or its formatted message.
 */
export const decodeField = <S extends Schema.ConstraintDecoder<unknown>>(
  schema: S,
  value: unknown,
  options?: SchemaAST.ParseOptions
): Result.Result<S['Type'], string> => {
  const parsed = Schema.decodeUnknownResult(schema)(value, options);
  return Result.isFailure(parsed) ? Result.fail(formatIssue(parsed.failure.issue)) : Result.succeed(parsed.success);
};

const invalid = (message: string, value: unknown, options: SchemaAST.ParseOptions) =>
  Effect.fail(new SchemaIssue.InvalidValue({ message }, value, options));

/**
 * @description Strict digit field decoder. A non-digit value fails decoding instead of coercing to a number.
 */
export const DigitText = Schema.String.pipe(Schema.check(Schema.isPattern(/^\d+$/, { message: 'must contain digits only' })));

/**
 * @description Strict digit field decoder, decoded to a number.
 */
export const Digits = DigitText.pipe(Schema.decodeTo(Schema.Int, SchemaTransformation.numberFromString));

/**
 * @description Strict 15-digit amount decoder: 12 integer digits and 3 decimals, returned as integer thousandths.
 */
export const AmountDigits = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^\d{15}$/, { message: 'must be 15 digits (12 digits and 3 decimals)' })),
  Schema.decodeTo(Schema.Int, SchemaTransformation.numberFromString)
);

/**
 * @description CODA debit/credit flag: `0` is credit, `1` is debit.
 */
export const CodaSignDigit = Schema.Literals(['0', '1']).pipe(
  Schema.decodeTo(
    Schema.Literals(['credit', 'debit']),
    SchemaTransformation.transform({
      decode: (digit: '0' | '1'): 'credit' | 'debit' => (digit === '0' ? 'credit' : 'debit'),
      encode: (sign: 'credit' | 'debit'): '0' | '1' => (sign === 'credit' ? '0' : '1'),
    })
  )
);

/**
 * @description CODA account structure digit, decoded to its numeric structure.
 */
export const AccountStructure = Schema.Literals(['0', '1', '2', '3']).pipe(
  Schema.decodeTo(
    Schema.Literals([0, 1, 2, 3]),
    SchemaTransformation.transform({
      decode: (digit: '0' | '1' | '2' | '3'): 0 | 1 | 2 | 3 => Option.getOrThrow(Number.parse(digit)) as 0 | 1 | 2 | 3,
      encode: (structure: 0 | 1 | 2 | 3): '0' | '1' | '2' | '3' => `${structure}` as '0' | '1' | '2' | '3',
    })
  )
);

/**
 * @description Three-digit structured communication format code.
 */
export const CommunicationFormat = Schema.String.pipe(Schema.check(Schema.isPattern(/^\d{3}$/, { message: 'must be a 3-digit code' })));

/**
 * @description Three-letter ISO currency code.
 */
export const Currency = Schema.String.pipe(Schema.check(Schema.isPattern(/^[A-Z]{3}$/, { message: 'must be a 3-letter ISO currency code' })));

/**
 * @description Two-letter ISO country code.
 */
export const Country = Schema.String.pipe(Schema.check(Schema.isPattern(/^[A-Z]{2}$/, { message: 'must be a 2-letter ISO country code' })));

/**
 * @description Twelve-digit Belgian account number.
 */
export const BelgianAccountNumber = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^\d{12}$/, { message: 'must be a 12-digit Belgian account number' }))
);

/**
 * @description CODA minimum flag: `1` means the minimum applies, `2` means it does not.
 */
export const MinimumFlag = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^[12]$/, { message: 'must be 1 (minimum applicable) or 2 (minimum not applicable)' })),
  Schema.decodeTo(
    Schema.Boolean,
    SchemaTransformation.transform({ decode: (value: string): boolean => value === '1', encode: (value: boolean): string => (value ? '1' : '2') })
  )
);

/**
 * @description HHMM time, normalised to `HH:MM`.
 */
export const Time = Schema.String.pipe(
  Schema.decodeTo(
    Schema.String,
    SchemaTransformation.transformEffect({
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
export const at = (line: string, start: number, end: number = start): string => String.slice(start - 1, end)(line);

/**
 * @description Same as {@link at}, with surrounding blanks removed.
 */
export const text = (line: string, start: number, end: number = start): string => String.trim(at(line, start, end));

export type CodaDateResult = Result.Result<string, 'format' | 'calendar'>;

/**
 * @description Parses a DDMMYY field, expanding the century with `yearBase`.
 */
export const parseCodaDate = (value: string, yearBase: number): CodaDateResult => {
  if (!/^\d{6}$/.test(value)) return Result.fail('format');

  const day = Number.parse(String.slice(0, 2)(value));
  const month = Number.parse(String.slice(2, 4)(value));
  const year = Number.parse(String.slice(4, 6)(value));

  if (Option.isNone(day) || Option.isNone(month) || Option.isNone(year)) return Result.fail('format');

  const fullYear = yearBase + year.value;
  const date = DateTime.make({ year: fullYear, month: month.value, day: day.value });
  if (Option.isNone(date)) return Result.fail('calendar');

  const parts = DateTime.toParts(date.value);
  if (parts.year !== fullYear || parts.month !== month.value || parts.day !== day.value) return Result.fail('calendar');

  return Result.succeed(DateTime.formatIsoDate(date.value));
};
