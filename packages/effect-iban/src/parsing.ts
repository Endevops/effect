/**
 * @description Safe parsing primitives.
 *
 * The IBAN world is mostly numeric strings: BBAN digits, check digits and identifier ranges. These schemas decode them without the silent coercions
 * of `Number.parseInt` -- only a non-empty run of decimal digits parses, anything else is a Schema failure.
 */

import * as Schema from 'effect/Schema';

/**
 * @description A non-empty string of decimal digits.
 */
export const Digits = /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isPattern(/^\d+$/));

/**
 * @description A string of decimal digits decoded to a finite number.
 */
export const IntFromDigits = /*@__PURE__*/ Digits.pipe(/*@__PURE__*/ Schema.decodeTo(Schema.FiniteFromString));
