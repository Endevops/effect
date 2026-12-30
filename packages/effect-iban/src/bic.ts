/**
 * @description BIC/SWIFT validation and parsing.
 *
 * A BIC is 8 or 11 characters: a four-letter bank code, a two-letter country code, a two-character location code, and an optional three-character
 * branch code. The country must be one the registry knows.
 *
 * The schemas are the API: {@link BICString} validates a BIC and reports every failure as a structured issue, and {@link BICFromString} decodes it
 * into {@link BIC} with the parts already split. Decoding normalizes lowercase input to uppercase at runtime, so the value returned is the value that
 * was validated; the decoded type stays plain `string` (no brand enforces uppercase at the type level).
 */

import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';
import * as SchemaTransformation from 'effect/SchemaTransformation';
import * as Str from 'effect/String';

import { CountryCode } from './country.ts';
import { defaultCountryRegistry } from './registry.ts';

const BIC_PATTERN = /^[a-zA-Z]{6}[a-zA-Z0-9]{2}([a-zA-Z0-9]{3})?$/;

/**
 * @description A validated BIC with its parts.
 */
export class BIC
  extends /*@__PURE__*/ Schema.Opaque<BIC, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      value: Schema.String,
      bankCode: Schema.String,
      countryCode: CountryCode,
      locationCode: Schema.String,
      branchCode: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.String),
      testBIC: Schema.Boolean,
    })
  ) {}

const BICChecks = /*@__PURE__*/ Schema.makeFilter<string>((input, _ast, options) => {
  const countryCode = Str.slice(4, 6)(input);
  const issues: Array<Schema.FilterIssue> = [];

  if (input !== Str.toUpperCase(input)) {
    issues.push({
      path: ['value'],
      issue: new SchemaIssue.InvalidValue({ message: 'BIC must be uppercase', expected: 'an uppercase BIC' }, input, options),
    });
  }

  if (defaultCountryRegistry.countries[countryCode] === undefined) {
    issues.push({
      path: ['countryCode'],
      issue: new SchemaIssue.InvalidValue(
        { message: `Unknown BIC country "${countryCode}"`, expected: 'a country known to the BIC registry' },
        countryCode,
        options
      ),
    });
  }

  if (!BIC_PATTERN.test(input)) {
    issues.push({
      path: ['value'],
      issue: new SchemaIssue.InvalidValue(
        {
          message: 'Wrong BIC format',
          expected:
            '8 or 11 characters: a four-letter bank code, a two-letter country code, a two-character location code and an optional three-character branch code',
        },
        input,
        options
      ),
    });
  }

  return issues;
});

const uppercaseBIC =
  /*@__PURE__*/
  SchemaTransformation.transform<string, string>({ decode: input => Str.toUpperCase(input), encode: value => value });

/**
 * @description A BIC that is well formed and whose country is known. Decodes lowercase input to its uppercase form; use {@link BICFromString} to get
 * the parts.
 */
export const BICString = /*@__PURE__*/ Schema.NonEmptyString.pipe(
  /*@__PURE__*/ Schema.decodeTo(Schema.String, uppercaseBIC),
  /*@__PURE__*/ Schema.check(BICChecks)
);

/**
 * @description A BIC decoded into {@link BIC}. Lowercase input is accepted and normalized to uppercase.
 */
export const BICFromString = /*@__PURE__*/ BICString.pipe(
  /*@__PURE__*/ Schema.decodeTo(
    BIC,
    /*@__PURE__*/ SchemaTransformation.transform<typeof BIC.Encoded, string>({
      decode: input => {
        const value = Str.toUpperCase(input);
        const branchCode = Str.slice(8)(value);
        return {
          value,
          bankCode: Str.slice(0, 4)(value),
          countryCode: Str.slice(4, 6)(value),
          locationCode: Str.slice(6, 8)(value),
          branchCode: branchCode === '' ? null : branchCode,
          testBIC: Str.slice(6, 8)(value)[1] === '0',
        };
      },
      encode: bic => bic.value,
    })
  )
);
