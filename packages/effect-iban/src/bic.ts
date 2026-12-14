/**
 * @description BIC/SWIFT validation and parsing.
 *
 * A BIC is 8 or 11 characters: a four-letter bank code, a two-letter country code, a two-character location code, and an optional three-character
 * branch code. The country must be one the registry knows.
 *
 * The schemas are the API: {@link BICString} validates a BIC and reports every failure as a structured issue, and {@link BICFromString} decodes it
 * into {@link BIC} with the parts already split.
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
export class BIC extends Schema.Opaque<BIC, { readonly brand: unique symbol }>()(
  Schema.Struct({
    value: Schema.String,
    bankCode: Schema.String,
    countryCode: CountryCode,
    locationCode: Schema.String,
    branchCode: Schema.OptionFromNullOr(Schema.String),
    testBIC: Schema.Boolean,
  })
) {}

const BICChecks = Schema.makeFilter<string>((input, _ast, options) => {
  const bic = Str.toUpperCase(input);
  const countryCode = Str.slice(4, 6)(bic);
  const issues: Array<Schema.FilterIssue> = [];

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

  if (!BIC_PATTERN.test(bic)) {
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

/**
 * @description A BIC that is well formed and whose country is known. Decodes to the string form; use {@link BICFromString} to get the parts.
 */
export const BICString = Schema.NonEmptyString.check(BICChecks);

/**
 * @description A BIC decoded into {@link BIC}. Lowercase input is accepted and normalized to uppercase.
 */
export const BICFromString = BICString.pipe(
  Schema.decodeTo(
    BIC,
    SchemaTransformation.transform<typeof BIC.Encoded, string>({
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
