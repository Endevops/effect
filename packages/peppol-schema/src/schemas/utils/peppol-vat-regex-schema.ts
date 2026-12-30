import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

import { isValidMod97_0208 } from '#/peppol-validations/is-valid-mod97-0208.ts';

/**
 * @description Belgian VAT number (`BE` + 10 digits with mod 97-0208 check digits). Effect port of the `BE` member of `vatRegexSchema`: prefix, exact
 * length, pattern, and mod 97 check-digit validation share the original `'Invalid belgian vat number'` message.
 */
const belgianVat = /*@__PURE__*/ Schema.String.check(
  /*@__PURE__*/ Schema.isStartingWith('BE'),
  /*@__PURE__*/ Schema.isBetweenLength(12, 12),
  /*@__PURE__*/ Schema.isPattern(/^BE[01]\d{9}$/),
  /*@__PURE__*/ Schema.makeFilter((value: string) => isValidMod97_0208(String.slice(2)(value)).success)
).annotate({ message: 'Invalid belgian vat number' });

/**
 * @description EU VAT identification number (one member per member-state prefix/pattern). Effect port of `vatRegexSchema` (`z.union([...])` of
 * `z.string().check(...)` members): each member keeps its original prefix + pattern checks as `Schema.String.check` filters.
 *
 * @example
 *   ```ts
 *   const value = 'DE123456789';
 *   ```;
 */
export const PeppolVatRegex = /*@__PURE__*/ Schema.Union([
  belgianVat,
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('AT'), /*@__PURE__*/ Schema.isPattern(/^ATU\d{8}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('BG'), /*@__PURE__*/ Schema.isPattern(/^BG\d{9,10}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('CY'), /*@__PURE__*/ Schema.isPattern(/^CY\d{8}L$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('CZ'), /*@__PURE__*/ Schema.isPattern(/^CZ\d{8,10}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('DE'), /*@__PURE__*/ Schema.isPattern(/^DE\d{9}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('DK'), /*@__PURE__*/ Schema.isPattern(/^DK\d{8}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('EE'), /*@__PURE__*/ Schema.isPattern(/^EE\d{9}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('EL'), /*@__PURE__*/ Schema.isPattern(/^EL\d{9}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('GR'), /*@__PURE__*/ Schema.isPattern(/^GR\d{9}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('ES'), /*@__PURE__*/ Schema.isPattern(/^ES[0-9A-Z]\d{7}[0-9A-Z]$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('FI'), /*@__PURE__*/ Schema.isPattern(/^FI\d{8}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('FR'), /*@__PURE__*/ Schema.isPattern(/^FR[0-9A-Z]{2}\d{9}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('GB'), /*@__PURE__*/ Schema.isPattern(/^GB(\d{9}(\d{3})?|[A-Z]{2}\d{3})$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('HU'), /*@__PURE__*/ Schema.isPattern(/^HU\d{8}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('IE'), /*@__PURE__*/ Schema.isPattern(/^IE\dS\d{5}L$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('IT'), /*@__PURE__*/ Schema.isPattern(/^IT\d{11}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('LT'), /*@__PURE__*/ Schema.isPattern(/^LT(\d{9}|\d{12})$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('LU'), /*@__PURE__*/ Schema.isPattern(/^LU\d{8}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('LV'), /*@__PURE__*/ Schema.isPattern(/^LV\d{11}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('MT'), /*@__PURE__*/ Schema.isPattern(/^MT\d{8}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('NL'), /*@__PURE__*/ Schema.isPattern(/^NL\d{9}B\d{2}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('PL'), /*@__PURE__*/ Schema.isPattern(/^PL\d{10}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('PT'), /*@__PURE__*/ Schema.isPattern(/^PT\d{9}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('RO'), /*@__PURE__*/ Schema.isPattern(/^RO\d{2,10}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('SE'), /*@__PURE__*/ Schema.isPattern(/^SE\d{12}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('SI'), /*@__PURE__*/ Schema.isPattern(/^SI\d{8}$/)),
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isStartingWith('SK'), /*@__PURE__*/ Schema.isPattern(/^SK\d{10}$/)),
]).pipe(Schema.toStandardSchemaV1);

/**
 * @description Decoded form of {@link PeppolVatRegex}.
 */
export type PeppolVatRegex = typeof PeppolVatRegex.Type;
