/**
 * @description Country-level IBAN metadata: the schema of one country's IBAN rules and the registry that holds them.
 *
 * A country's IBAN is a fixed-length string made of a two-letter country code, two check digits and a country-specific BBAN. This module models that
 * specification with `Schema` so both the bundled registry and any registry a caller builds are validated the same way.
 */

import * as Schema from 'effect/Schema';

/**
 * @description A two-letter ISO 3166-1 alpha-2 code, as used at the start of an IBAN and in the fifth and sixth characters of a BIC.
 */
export class CountryCode extends /*@__PURE__*/ Schema.String.pipe(/*@__PURE__*/ Schema.check(/*@__PURE__*/ Schema.isPattern(/^[A-Z]{2}$/))) {}

/**
 * @description A `"from-to"` position pair in BBAN coordinates: 0-based offsets inside the BBAN (the part after the country code and check digits),
 * both ends inclusive, e.g. `"4-7"` is the fifth through eighth BBAN characters. Every identifier range uses this one coordinate system; slicing
 * happens on the BBAN, never on the whole IBAN.
 */
export class IdentifierRange extends /*@__PURE__*/ Schema.String.pipe(/*@__PURE__*/ Schema.check(/*@__PURE__*/ Schema.isPattern(/^\d+-\d+$/))) {}

/**
 * @description What a country's IBAN looks like. Every field is optional because a country may be known without being usable (the bundled registry
 * lists all ISO countries; only some have IBAN rules).
 */
export const CountrySpecSchema = /*@__PURE__*/ Schema.Struct({
  /**
   * @description Total IBAN length, including country code and check digits.
   */
  chars: /*@__PURE__*/ Schema.optional(Schema.Int),
  /**
   * @description Regular expression the BBAN (the part after the check digits) must match.
   */
  bbanRegexp: /*@__PURE__*/ Schema.optional(Schema.String),
  /**
   * @description Whether the country is part of the official IBAN registry.
   */
  ibanRegistry: /*@__PURE__*/ Schema.optional(Schema.Boolean),
  /**
   * @description Whether the country is part of the SEPA initiative.
   */
  sepa: /*@__PURE__*/ Schema.optional(Schema.Boolean),
  /**
   * @description Position of the bank identifier inside the BBAN.
   */
  bankIdentifier: /*@__PURE__*/ Schema.optional(IdentifierRange),
  /**
   * @description Position of the branch identifier inside the BBAN.
   */
  branchIdentifier: /*@__PURE__*/ Schema.optional(IdentifierRange),
  /**
   * @description Position of the account number inside the BBAN.
   */
  accountIdentifier: /*@__PURE__*/ Schema.optional(IdentifierRange),
});

/**
 * @description The data shape of a country's IBAN rules, decoded from {@link CountrySpecSchema}.
 */
export type CountrySpec = typeof CountrySpecSchema.Type;

/**
 * @description A country-specific BBAN check (weights and check digits), returning whether the account part is internally consistent.
 */
export type BBANValidator = (bban: string) => boolean;

/**
 * @description A country's specification plus the optional national BBAN checksum rule. The validator cannot live in {@link CountrySpec} because
 * functions are not data.
 */
export interface CountryDefinition extends CountrySpec {
  readonly bbanValidation?: BBANValidator;
}

/**
 * @description An immutable set of country definitions. Extend it with `Registry` helpers instead of mutating a global.
 */
export interface CountryRegistry {
  readonly countries: Readonly<Record<string, CountryDefinition>>;
}

/**
 * @description The public, data-only view of a country returned by `getCountrySpecifications`. Nullable fields become `Option`, matching how absent
 * data is modelled across the package.
 */
export const CountryInfoSchema = /*@__PURE__*/ Schema.Struct({
  chars: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.Int),
  bbanRegexp: /*@__PURE__*/ Schema.OptionFromNullOr(Schema.String),
  ibanRegistry: Schema.Boolean,
  sepa: Schema.Boolean,
});

/**
 * @description The data shape of {@link CountryInfoSchema}.
 */
export type CountryInfo = typeof CountryInfoSchema.Type;

/**
 * @description Public country view keyed by country code.
 */
export type CountryInfoMap = Record<string, CountryInfo>;
