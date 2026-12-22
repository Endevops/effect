/**
 * @description This oracle owns composition, formatting, and letter conversion for IBANs in `@endevops/effect-iban`, checked on the strings and
 * options those calls return. It owns `src/iban.ts#composeIBAN`, `src/iban.ts#friendlyFormatIBAN`, `src/checksums.ts#replaceCharacterWithCode`, and,
 * for extracted identifiers, `src/iban.ts#extractIBAN`. The validation properties below additionally own `validateIBAN`, `isValidIBAN`, `parseIBAN`,
 * and `isValidBBAN`.
 *
 * ```ts
 * composeIBAN({ countryCode: 'NL', bban: 'ABNA0417164300' }); // → Option.some('NL91ABNA0417164300')
 * composeIBAN({ countryCode: 'BE', bban: '539007547035' }); // → Option.none(): the national check fails
 * friendlyFormatIBAN(Option.some('NL91ABNA0417164300'), '$1'); // → 'NL91$1ABNA$1...' with the separator kept literal
 * replaceCharacterWithCode('AZaz_'); // → '10351035_' — letters in either case, everything else unchanged
 * extractIBAN(Option.some('BE68539007547034')); // → valid, accountNumber is the BBAN account segment
 * ```
 *
 * The case that gets the promise wrong: the documented Belgian sample BBAN is `539007547034`, whose last two digits are the rest modulo 97. Change
 * the last digit to `539007547035` and composition must refuse the BBAN, not mint an IBAN around it.
 *
 * Three shared parts predict every law below. The spec verdict decides, from the frozen country snapshot, whether a country is known and whether a
 * BBAN matches its length, format, and national check. The check digits are MOD-97 arithmetic over the rearranged IBAN, computed with `BigInt`.
 * Literal string rules group in fours and convert letters, leaving every other character alone. Each law reads off these parts instead of
 * reinterpreting the country table on its own.
 *
 * For every country code and BBAN string, `composeIBAN` returns `Option.some` exactly when the country has IBAN rules, the electronic BBAN matches
 * the country's length and format, and the national check passes where the country has one; a BBAN failing its national check composes to
 * `Option.none()` instead of an IBAN the library itself rejects. For every composed value, the two check digits equal the independent MOD-97 result.
 * For every optional input and separator string, `friendlyFormatIBAN` groups the electronic form in fours joined by the separator literally. For
 * every string, `replaceCharacterWithCode` maps `A`–`Z` and `a`–`z` to 10–35 and leaves digits and all other characters unchanged. For every
 * generated input, the owned calls return their `Effect`/`Option` results without throwing. For every IBAN over the extracted-identifier countries,
 * `extractIBAN` reports the bank, branch, and account segments of the BBAN, and reports no identifiers for an invalid IBAN.
 *
 * The model reads a frozen snapshot of the country table — code, total length, BBAN format, and which documented national formula applies — copied
 * from the bundled registry data, plus the identifier ranges for the extraction countries. Histories generate BBANs from those formats and then
 * truncate, corrupt, or digit-flip them, so both outcomes of every law run every campaign; constructed histories pin the Belgian national boundary,
 * `$` separators and high punctuation. The driver calls the public functions and records only their returned
 * values; the check compares those observations with the model at each checkpoint.
 *
 * Limits: BIC validation and the CLI are outside this file. Extraction identifiers are checked over fifteen named countries; parse fields are checked
 * over the whole registry. Country codes are generated uppercase. Input normalization (spaces, dashes and dots stripped, uppercased) is claimed by
 * the validation, BBAN and compose laws. Lone surrogates are outside the string grammar. The snapshot is frozen: a registry update must refresh it
 * in the same change as the production data.
 */

import type { Observation } from '@tanstack/oracles';

import { differs, oracleProperty, pass } from '@tanstack/oracles';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';
import fc from 'fast-check';
import { expect, test } from 'vitest';

import type { ComposeIBANParams } from './index.ts';

import * as Iban from './index.ts';

type NationalKind = 'be' | 'cin' | 'czsk' | 'ee' | 'es' | 'fr' | 'hr' | 'hu' | 'mod97self' | 'no' | 'pl';

interface Spec {
  readonly code: string;
  readonly chars: number;
  readonly regexp: string;
  readonly national: NationalKind | null;
}

// Frozen snapshot of the bundled registry's composition-relevant fields. This copy guards
// drift against production (asserted at the end of this file); correctness against the SWIFT
// text itself is guarded separately in iban.spec.ts, whose meta-validation tests derive
// expectations from registry.txt and cross-check the generated table byte for byte.
const SPEC: ReadonlyArray<Spec> = [
  { code: 'AD', chars: 24, regexp: '^[0-9]{8}[A-Z0-9]{12}$', national: null },
  { code: 'AE', chars: 23, regexp: '^[0-9]{19}$', national: null },
  { code: 'AL', chars: 28, regexp: '^[0-9]{8}[A-Z0-9]{16}$', national: null },
  { code: 'AO', chars: 25, regexp: '^[0-9]{21}$', national: null },
  { code: 'AT', chars: 20, regexp: '^[0-9]{16}$', national: null },
  { code: 'AX', chars: 18, regexp: '^[0-9]{14}$', national: null },
  { code: 'AZ', chars: 28, regexp: '^[A-Z]{4}[A-Z0-9]{20}$', national: null },
  { code: 'BA', chars: 20, regexp: '^[0-9]{16}$', national: 'mod97self' },
  { code: 'BE', chars: 16, regexp: '^[0-9]{12}$', national: 'be' },
  { code: 'BF', chars: 28, regexp: '^[A-Z0-9]{2}[0-9]{22}$', national: null },
  { code: 'BG', chars: 22, regexp: '^[A-Z]{4}[0-9]{6}[A-Z0-9]{8}$', national: null },
  { code: 'BH', chars: 22, regexp: '^[A-Z]{4}[A-Z0-9]{14}$', national: null },
  { code: 'BI', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'BJ', chars: 28, regexp: '^[A-Z0-9]{2}[0-9]{22}$', national: null },
  { code: 'BL', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'BR', chars: 29, regexp: '^[A-Z0-9]{8}[0-9]{15}[A-Z0-9]{2}$', national: null },
  { code: 'BY', chars: 28, regexp: '^[A-Z0-9]{4}[0-9]{4}[A-Z0-9]{16}$', national: null },
  { code: 'CF', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'CG', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'CH', chars: 21, regexp: '^[0-9]{5}[A-Z0-9]{12}$', national: null },
  { code: 'CI', chars: 28, regexp: '^[A-Z]{1}[0-9]{23}$', national: null },
  { code: 'CM', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'CR', chars: 22, regexp: '^[0-9]{18}$', national: null },
  { code: 'CV', chars: 25, regexp: '^[0-9]{21}$', national: null },
  { code: 'CY', chars: 28, regexp: '^[0-9]{8}[A-Z0-9]{16}$', national: null },
  { code: 'CZ', chars: 24, regexp: '^[0-9]{20}$', national: 'czsk' },
  { code: 'DE', chars: 22, regexp: '^[0-9]{18}$', national: null },
  { code: 'DJ', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'DK', chars: 18, regexp: '^[0-9]{14}$', national: null },
  { code: 'DO', chars: 28, regexp: '^[A-Z0-9]{4}[0-9]{20}$', national: null },
  { code: 'DZ', chars: 26, regexp: '^[0-9]{22}$', national: null },
  { code: 'EE', chars: 20, regexp: '^[0-9]{16}$', national: 'ee' },
  { code: 'EG', chars: 29, regexp: '^[0-9]{25}$', national: null },
  { code: 'ES', chars: 24, regexp: '^[0-9]{20}$', national: 'es' },
  { code: 'FI', chars: 18, regexp: '^[0-9]{14}$', national: null },
  { code: 'FK', chars: 18, regexp: '^[A-Z]{2}[0-9]{12}$', national: null },
  { code: 'FO', chars: 18, regexp: '^[0-9]{14}$', national: null },
  { code: 'FR', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'GA', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'GB', chars: 22, regexp: '^[A-Z]{4}[0-9]{14}$', national: null },
  { code: 'GE', chars: 22, regexp: '^[A-Z]{2}[0-9]{16}$', national: null },
  { code: 'GF', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'GI', chars: 23, regexp: '^[A-Z]{4}[A-Z0-9]{15}$', national: null },
  { code: 'GL', chars: 18, regexp: '^[0-9]{14}$', national: null },
  { code: 'GP', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'GQ', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'GR', chars: 27, regexp: '^[0-9]{7}[A-Z0-9]{16}$', national: null },
  { code: 'GT', chars: 28, regexp: '^[A-Z0-9]{24}$', national: null },
  { code: 'GW', chars: 25, regexp: '^[A-Z]{2}[0-9]{19}$', national: null },
  { code: 'HN', chars: 28, regexp: '^[A-Z]{4}[0-9]{20}$', national: null },
  { code: 'HR', chars: 21, regexp: '^[0-9]{17}$', national: 'hr' },
  { code: 'HU', chars: 28, regexp: '^[0-9]{24}$', national: 'hu' },
  { code: 'IE', chars: 22, regexp: '^[A-Z]{4}[0-9]{14}$', national: null },
  { code: 'IL', chars: 23, regexp: '^[0-9]{19}$', national: null },
  { code: 'IQ', chars: 23, regexp: '^[A-Z]{4}[0-9]{15}$', national: null },
  { code: 'IR', chars: 26, regexp: '^[0-9]{22}$', national: null },
  { code: 'IS', chars: 26, regexp: '^[0-9]{22}$', national: null },
  { code: 'IT', chars: 27, regexp: '^[A-Z]{1}[0-9]{10}[A-Z0-9]{12}$', national: 'cin' },
  { code: 'JO', chars: 30, regexp: '^[A-Z]{4}[0-9]{4}[A-Z0-9]{18}$', national: null },
  { code: 'KM', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'KW', chars: 30, regexp: '^[A-Z]{4}[A-Z0-9]{22}$', national: null },
  { code: 'KZ', chars: 20, regexp: '^[0-9]{3}[A-Z0-9]{13}$', national: null },
  { code: 'LB', chars: 28, regexp: '^[0-9]{4}[A-Z0-9]{20}$', national: null },
  { code: 'LC', chars: 32, regexp: '^[A-Z]{4}[A-Z0-9]{24}$', national: null },
  { code: 'LI', chars: 21, regexp: '^[0-9]{5}[A-Z0-9]{12}$', national: null },
  { code: 'LT', chars: 20, regexp: '^[0-9]{16}$', national: null },
  { code: 'LU', chars: 20, regexp: '^[0-9]{3}[A-Z0-9]{13}$', national: null },
  { code: 'LV', chars: 21, regexp: '^[A-Z]{4}[A-Z0-9]{13}$', national: null },
  { code: 'LY', chars: 25, regexp: '^[0-9]{21}$', national: null },
  { code: 'MA', chars: 28, regexp: '^[0-9]{24}$', national: null },
  { code: 'MC', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'MD', chars: 24, regexp: '^[A-Z0-9]{20}$', national: null },
  { code: 'ME', chars: 22, regexp: '^[0-9]{18}$', national: 'mod97self' },
  { code: 'MF', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'MG', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'MK', chars: 19, regexp: '^[0-9]{3}[A-Z0-9]{10}[0-9]{2}$', national: 'mod97self' },
  { code: 'ML', chars: 28, regexp: '^[A-Z0-9]{2}[0-9]{22}$', national: null },
  { code: 'MN', chars: 20, regexp: '^[0-9]{16}$', national: null },
  { code: 'MQ', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'MR', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'MT', chars: 31, regexp: '^[A-Z]{4}[0-9]{5}[A-Z0-9]{18}$', national: null },
  { code: 'MU', chars: 30, regexp: '^[A-Z]{4}[0-9]{19}[A-Z]{3}$', national: null },
  { code: 'MZ', chars: 25, regexp: '^[0-9]{21}$', national: null },
  { code: 'NC', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'NE', chars: 28, regexp: '^[A-Z]{2}[0-9]{22}$', national: null },
  { code: 'NI', chars: 28, regexp: '^[A-Z]{4}[0-9]{20}$', national: null },
  { code: 'NL', chars: 18, regexp: '^[A-Z]{4}[0-9]{10}$', national: null },
  { code: 'NO', chars: 15, regexp: '^[0-9]{11}$', national: 'no' },
  { code: 'OM', chars: 23, regexp: '^[0-9]{3}[A-Z0-9]{16}$', national: null },
  { code: 'PF', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'PK', chars: 24, regexp: '^[A-Z]{4}[A-Z0-9]{16}$', national: null },
  { code: 'PL', chars: 28, regexp: '^[0-9]{24}$', national: 'pl' },
  { code: 'PM', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'PS', chars: 29, regexp: '^[A-Z]{4}[A-Z0-9]{21}$', national: null },
  { code: 'PT', chars: 25, regexp: '^[0-9]{21}$', national: 'mod97self' },
  { code: 'QA', chars: 29, regexp: '^[A-Z]{4}[A-Z0-9]{21}$', national: null },
  { code: 'RE', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'RO', chars: 24, regexp: '^[A-Z]{4}[A-Z0-9]{16}$', national: null },
  { code: 'RS', chars: 22, regexp: '^[0-9]{18}$', national: 'mod97self' },
  { code: 'RU', chars: 33, regexp: '^[0-9]{14}[A-Z0-9]{15}$', national: null },
  { code: 'SA', chars: 24, regexp: '^[0-9]{2}[A-Z0-9]{18}$', national: null },
  { code: 'SC', chars: 31, regexp: '^[A-Z]{4}[0-9]{20}[A-Z]{3}$', national: null },
  { code: 'SD', chars: 18, regexp: '^[0-9]{14}$', national: null },
  { code: 'SE', chars: 24, regexp: '^[0-9]{20}$', national: null },
  { code: 'SI', chars: 19, regexp: '^[0-9]{15}$', national: 'mod97self' },
  { code: 'SK', chars: 24, regexp: '^[0-9]{20}$', national: 'czsk' },
  { code: 'SM', chars: 27, regexp: '^[A-Z]{1}[0-9]{10}[A-Z0-9]{12}$', national: 'cin' },
  { code: 'SN', chars: 28, regexp: '^[A-Z]{2}[0-9]{22}$', national: null },
  { code: 'SO', chars: 23, regexp: '^[0-9]{19}$', national: null },
  { code: 'ST', chars: 25, regexp: '^[0-9]{21}$', national: null },
  { code: 'SV', chars: 28, regexp: '^[A-Z]{4}[0-9]{20}$', national: null },
  { code: 'TD', chars: 27, regexp: '^[0-9]{23}$', national: null },
  { code: 'TF', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'TG', chars: 28, regexp: '^[A-Z]{2}[0-9]{22}$', national: null },
  { code: 'TL', chars: 23, regexp: '^[0-9]{19}$', national: null },
  { code: 'TN', chars: 24, regexp: '^[0-9]{20}$', national: null },
  { code: 'TR', chars: 26, regexp: '^[0-9]{6}[A-Z0-9]{16}$', national: null },
  { code: 'UA', chars: 29, regexp: '^[0-9]{6}[A-Z0-9]{19}$', national: null },
  { code: 'VA', chars: 22, regexp: '^[0-9]{18}$', national: null },
  { code: 'VG', chars: 24, regexp: '^[A-Z]{4}[0-9]{16}$', national: null },
  { code: 'WF', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
  { code: 'XK', chars: 20, regexp: '^[0-9]{16}$', national: null },
  { code: 'YE', chars: 30, regexp: '^[A-Z]{4}[0-9]{4}[A-Z0-9]{18}$', national: null },
  { code: 'YT', chars: 27, regexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$', national: 'fr' },
];

const specByCode = new Map(SPEC.map(spec => [spec.code, spec] as const));

const electronic = (value: string): string => value.replaceAll(/[\s.-]+/g, '').toUpperCase();

const digitValue = (character: string): number | null => (character >= '0' && character <= '9' ? character.charCodeAt(0) - 48 : null);

const weightedSum = (value: string, weights: ReadonlyArray<number>): number | null => {
  let sum = 0;
  const count = Math.min(value.length, weights.length);
  for (let index = 0; index < count; index += 1) {
    const digit = digitValue(value.charAt(index));
    if (digit === null) return null;
    sum += digit * (weights[index] ?? 0);
  }
  return sum;
};

const mod97Digits = (value: string): number | null => {
  // No digits is not a numeric string: production parses through IntFromDigits, where a missing digit fails the check.
  if (value === '') return null;
  let remainder = 0;
  for (const character of value) {
    const digit = digitValue(character);
    if (digit === null) return null;
    remainder = (remainder * 10 + digit) % 97;
  }
  return remainder;
};

const mod97Big = (value: string): bigint | null => {
  let numeric = '';
  for (const character of value) {
    const digit = digitValue(character);
    if (digit !== null) numeric += character;
    else if (character >= 'A' && character <= 'Z') numeric += String(character.charCodeAt(0) - 55);
    else if (character >= 'a' && character <= 'z') numeric += String(character.charCodeAt(0) - 87);
    else return null;
  }
  return numeric === '' ? null : BigInt(numeric) % 97n;
};

const controlMod10 = (sum: number): number => (sum % 10 === 0 ? 0 : 10 - (sum % 10));
const controlMod11Special = (sum: number): number => {
  const remainder = sum % 11;
  return remainder === 0 ? 0 : remainder === 1 ? 1 : 11 - remainder;
};

const mod1110 = (value: string, control: number): boolean => {
  let current = 10;
  for (const character of value) {
    const digit = digitValue(character);
    if (digit === null) return false;
    const next = current + digit;
    const normalized = next % 10 === 0 ? next : next % 10;
    current = (normalized * 2) % 11;
  }
  return control === (11 - current === 10 ? 0 : 11 - current);
};

const frenchLetterValues: Readonly<Record<string, string>> = {
  A: '1',
  J: '1',
  B: '2',
  K: '2',
  S: '2',
  C: '3',
  L: '3',
  T: '3',
  D: '4',
  M: '4',
  U: '4',
  E: '5',
  N: '5',
  V: '5',
  F: '6',
  O: '6',
  W: '6',
  G: '7',
  P: '7',
  X: '7',
  H: '8',
  Q: '8',
  Y: '8',
  I: '9',
  R: '9',
  Z: '9',
};

// The national rules, stated from their documented formulas per country group.
function nationalCheck(kind: NationalKind, rawBban: string): boolean {
  const bban = rawBban.replaceAll(/[\s.]+/g, '');
  switch (kind) {
    case 'mod97self':
      return mod97Digits(bban) === 1;
    case 'be': {
      if (!/^[0-9]{2}$/.test(bban.slice(-2))) return false;
      const head = mod97Digits(bban.slice(0, -2));
      return head !== null && (head === 0 ? 97 : head) === Number(bban.slice(-2));
    }
    case 'no': {
      const sum = weightedSum(bban.slice(0, 10), [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]);
      const control = digitValue(bban.charAt(10));
      if (sum === null || control === null) return false;
      const remainder = sum % 11;
      return control === (remainder === 0 ? 0 : 11 - remainder);
    }
    case 'pl': {
      const sum = weightedSum(bban.slice(0, 7), [3, 9, 7, 1, 3, 9, 7]);
      const control = digitValue(bban.charAt(7));
      return sum !== null && control !== null && control === controlMod10(sum);
    }
    case 'es': {
      const bank = weightedSum(bban.slice(0, 8), [4, 8, 5, 10, 9, 7, 3, 6]);
      const account = weightedSum(bban.slice(10, 20), [1, 2, 4, 8, 5, 10, 9, 7, 3, 6]);
      if (bank === null || account === null) return false;
      return digitValue(bban.charAt(8)) === controlMod11Special(bank) && digitValue(bban.charAt(9)) === controlMod11Special(account);
    }
    case 'hr':
      return mod1110(bban.slice(0, 6), digitValue(bban.charAt(6)) ?? -1) && mod1110(bban.slice(7, 16), digitValue(bban.charAt(16)) ?? -1);
    case 'czsk': {
      const prefix = weightedSum(bban.slice(4, 9), [10, 5, 8, 4, 2, 1]);
      const suffix = weightedSum(bban.slice(10, 19), [6, 3, 7, 9, 10, 5, 8, 4, 2, 1]);
      if (prefix === null || suffix === null) return false;
      return digitValue(bban.charAt(9)) === controlMod11Special(prefix) && digitValue(bban.charAt(19)) === controlMod11Special(suffix);
    }
    case 'ee': {
      const sum = weightedSum(bban.slice(2, 15), [7, 1, 3, 7, 1, 3, 7, 1, 3, 7, 1, 3, 7]);
      const control = digitValue(bban.charAt(15));
      return sum !== null && control !== null && control === controlMod10(sum);
    }
    case 'cin': {
      const oddDigits = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21];
      const oddLetters = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 22, 25, 24, 23, 23];
      const value = (character: string, oddPosition: boolean): number | null => {
        if (character >= '0' && character <= '9') return oddPosition ? (oddDigits[Number(character)] ?? 0) : Number(character);
        if (character >= 'A' && character <= 'Z') return oddPosition ? (oddLetters[character.charCodeAt(0) - 65] ?? 0) : character.charCodeAt(0) - 65;
        return null;
      };
      if (bban.length !== 23 || !/^[A-Z]$/.test(bban.charAt(0))) return false;
      let sum = 0;
      for (let index = 1; index < bban.length; index += 1) {
        const part = value(bban.charAt(index), index % 2 === 1);
        if (part === null) return false;
        sum += part;
      }
      return bban.charCodeAt(0) - 65 === sum % 26;
    }
    case 'fr': {
      let converted = '';
      for (const character of bban) converted += frenchLetterValues[character] ?? character;
      return mod97Digits(converted) === 0;
    }
    case 'hu': {
      const weights = [9, 7, 3, 1, 9, 7, 3, 1, 9, 7, 3, 1, 9, 7, 3];
      const shortAccount = bban.endsWith('00000000');
      const bank = weightedSum(bban.slice(0, 7), weights);
      const account = weightedSum(shortAccount ? bban.slice(8, 15) : bban.slice(8, 23), weights);
      if (bank === null || account === null) return false;
      return digitValue(bban.charAt(7)) === controlMod10(bank) && digitValue(bban.charAt(shortAccount ? 15 : 23)) === controlMod10(account);
    }
  }
}

const independentCheckDigits = (countryCode: string, bban: string): string | null => {
  const remainder = mod97Big(`${bban}${countryCode}00`);
  return remainder === null ? null : String(98 - Number(remainder)).padStart(2, '0');
};

const specComposes = (spec: Spec, electronicBban: string): boolean =>
  electronicBban.length === spec.chars - 4 &&
  new RegExp(spec.regexp).test(electronicBban) &&
  (spec.national === null || nationalCheck(spec.national, electronicBban));

const expectedCompose = (countryCode: string | undefined, rawBban: string): string | null => {
  const spec = countryCode === undefined ? undefined : specByCode.get(countryCode);
  if (spec === undefined) return null;
  const bban = electronic(rawBban);
  if (!specComposes(spec, bban)) return null;
  const digits = independentCheckDigits(spec.code, bban);
  return digits === null ? null : `${spec.code}${digits}${bban}`;
};

const expandPool = (charClass: string): string => {
  let pool = '';
  for (let index = 0; index < charClass.length; index += 1) {
    if (charClass.charAt(index + 1) === '-' && charClass.charAt(index + 2) !== '') {
      const from = charClass.charCodeAt(index);
      const to = charClass.charCodeAt(index + 2);
      for (let code = from; code <= to; code += 1) pool += String.fromCharCode(code);
      index += 2;
    } else {
      pool += charClass.charAt(index);
    }
  }
  return pool;
};

const buildBban = (spec: Spec, picks: ReadonlyArray<number>): string => {
  let bban = '';
  let cursor = 0;
  const nextPick = (): number => {
    const pick = picks[cursor] ?? 0;
    cursor += 1;
    return pick;
  };
  const body = spec.regexp.replace(/^\^/, '').replace(/\$$/, '');
  const tokenPattern = /\[([^\]]+)\]\{(\d+)\}|\\d\{(\d+)\}|\\d|./g;
  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(body)) !== null) {
    if (match[1] !== undefined) {
      const pool = expandPool(match[1]);
      const count = Number(match[2]);
      for (let index = 0; index < count; index += 1) {
        bban += pool.charAt(nextPick() % pool.length);
      }
    } else if (match[3] !== undefined) {
      for (let index = 0; index < Number(match[3]); index += 1) {
        bban += String(nextPick() % 10);
      }
    } else if (match[0] === '\\d') {
      bban += String(nextPick() % 10);
    } else {
      bban += match[0];
    }
  }
  return bban;
};

const flipCharacter = (character: string): string => {
  const digit = digitValue(character);
  if (digit !== null) return String((digit + 1) % 10);
  if (character >= 'A' && character <= 'Z') return character === 'Z' ? 'A' : String.fromCharCode(character.charCodeAt(0) + 1);
  return '0';
};

const tamperBban = (bban: string, tamper: number): string => {
  switch (tamper % 4) {
    case 1:
      return bban.slice(0, -1);
    case 2:
      return bban === '' ? '!' : `!${bban.slice(1)}`;
    case 3:
      return bban === '' ? bban : flipCharacter(bban.charAt(0)) + bban.slice(1);
    default:
      return bban;
  }
};

interface ComposeHistory {
  readonly countryIndex: number;
  readonly countryOverride: string;
  readonly picks: ReadonlyArray<number>;
  readonly tamper: number;
}

interface ComposePlan {
  readonly countryCode: string | undefined;
  readonly bban: string;
}

const composeArbitrary = fc.record({
  countryIndex: fc.nat({ max: 500 }),
  countryOverride: fc.constantFrom('', 'ZZ', 'missing'),
  picks: fc.array(fc.nat({ max: 999 }), { maxLength: 48 }),
  tamper: fc.nat({ max: 3 }),
});

const resolveCompose = (history: ComposeHistory): ComposePlan => {
  const spec = SPEC[history.countryIndex % SPEC.length] ?? SPEC[0]!;
  return {
    countryCode: history.countryOverride === '' ? spec.code : history.countryOverride === 'missing' ? undefined : history.countryOverride,
    bban: tamperBban(buildBban(spec, history.picks), history.tamper),
  };
};

const observedValue = (observations: ReadonlyArray<Observation>, checkpoint: string): unknown =>
  observations.find(observation => observation.checkpoint === checkpoint)?.value;

const paramsFor = (plan: ComposePlan): ComposeIBANParams =>
  plan.countryCode === undefined ? { bban: plan.bban } : { countryCode: plan.countryCode, bban: plan.bban };

const composeDriver = (plan: ComposePlan, observe: (checkpoint: string, value: unknown) => void): void => {
  try {
    observe('composed', Option.getOrNull(Effect.runSync(Iban.composeIBAN(paramsFor(plan)))));
  } catch {
    observe('composed', 'threw');
  }
};

const digitsOfComposed = (value: string): string => value.slice(2, 4);

const beIndex = SPEC.findIndex(spec => spec.code === 'BE');
const nlIndex = SPEC.findIndex(spec => spec.code === 'NL');
const digits = (text: string): ReadonlyArray<number> => [...text].map(c => c.charCodeAt(0) - 48);

oracleProperty({
  id: 'compose-completeness',
  law: {
    statement:
      'For every country code and BBAN string, composeIBAN returns Option.some exactly when the country has IBAN rules, the electronic BBAN matches the country length and format, and the national check passes where the country has one.',
    authority:
      'packages/effect-iban/src/iban.ts:326 "Returns Option.none() when the country is unknown, the BBAN is invalid, or the length does not match"; BBAN validity includes the national check at iban.ts:240 and the four validation parts at iban.ts:4.',
    limits:
      'Country codes in generated histories are uppercase; a frozen spec snapshot must be refreshed when the bundled registry data changes. QR-IBAN rules do not affect composition.',
  },
  histories: {
    arbitrary: composeArbitrary,
    states: ['compose-some', 'compose-none-national', 'compose-none-format', 'compose-none-unknown'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      {
        name: 'be-national-fail',
        enters: ['compose-none-national'],
        build: (generated): ComposeHistory => ({
          ...generated,
          countryIndex: beIndex,
          countryOverride: '',
          picks: digits('539007547035'),
          tamper: 0,
        }),
      },
      {
        name: 'be-national-pass',
        enters: ['compose-some'],
        build: (generated): ComposeHistory => ({
          ...generated,
          countryIndex: beIndex,
          countryOverride: '',
          picks: digits('539007547034'),
          tamper: 0,
        }),
      },
      {
        name: 'nl-format-fail',
        enters: ['compose-none-format'],
        build: (generated): ComposeHistory => ({ ...generated, countryIndex: nlIndex, countryOverride: '', tamper: 2 }),
      },
      {
        name: 'unknown-country',
        enters: ['compose-none-unknown'],
        build: (generated): ComposeHistory => ({ ...generated, countryOverride: 'ZZ', tamper: 0 }),
      },
      {
        name: 'missing-country',
        enters: ['compose-none-unknown'],
        build: (generated): ComposeHistory => ({ ...generated, countryOverride: 'missing', tamper: 0 }),
      },
    ],
  },
  resolve: resolveCompose,
  model: plan => expectedCompose(plan.countryCode, plan.bban),
  reached: plan => {
    const expected = expectedCompose(plan.countryCode, plan.bban);
    if (expected !== null) return ['compose-some'];
    const spec = plan.countryCode === undefined ? undefined : specByCode.get(plan.countryCode);
    if (spec === undefined) return ['compose-none-unknown'];
    const bban = electronic(plan.bban);
    return specComposes(spec, bban)
      ? []
      : [new RegExp(spec.regexp).test(bban) && bban.length === spec.chars - 4 ? 'compose-none-national' : 'compose-none-format'];
  },
  driver: composeDriver,
  check: (_plan, observations, expected) => differs('composed', 'compose-completeness', observedValue(observations, 'composed'), expected) ?? pass,
  calibrations: [
    {
      name: 'minted-anyway',
      law: 'compose-completeness',
      history: { constructed: 'be-national-fail' },
      corrupt: trace =>
        trace.map(observation => (observation.checkpoint === 'composed' ? { ...observation, value: 'BE41539007547035' } : observation)),
    },
  ],
  owns: ['src/iban.ts#composeIBAN'],
});

oracleProperty({
  id: 'compose-check-digits',
  law: {
    statement:
      'For every country and BBAN that composeIBAN returns as Option.some, the two check digits equal 98 minus the independent MOD-97 remainder over BBAN plus country plus 00.',
    authority:
      'packages/effect-iban/src/iban.ts:326 "computing the check digits"; IBAN structure CCkkBBAN at iban.ts:4. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: the adopted laws for this oracle.',
    limits: 'Conditional on a composed value existing; completeness is the compose-completeness law.',
  },
  histories: {
    arbitrary: composeArbitrary,
    states: ['compose-some'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      {
        name: 'be-digits',
        enters: ['compose-some'],
        build: (generated): ComposeHistory => ({
          ...generated,
          countryIndex: beIndex,
          countryOverride: '',
          picks: digits('539007547034'),
          tamper: 0,
        }),
      },
      {
        name: 'nl-digits',
        enters: ['compose-some'],
        build: (generated): ComposeHistory => ({
          ...generated,
          countryIndex: nlIndex,
          countryOverride: '',
          picks: [0, 1, 2, 27, 0, 4, 1, 7, 1, 6, 4, 3, 0, 0],
          tamper: 0,
        }),
      },
    ],
  },
  resolve: resolveCompose,
  model: plan => {
    const expected = expectedCompose(plan.countryCode, plan.bban);
    return expected === null ? null : digitsOfComposed(expected);
  },
  reached: plan => (expectedCompose(plan.countryCode, plan.bban) === null ? [] : ['compose-some']),
  driver: (plan, observe) => {
    try {
      const composed = Option.getOrNull(Effect.runSync(Iban.composeIBAN(paramsFor(plan))));
      observe('composed', composed);
      observe('check-digits', composed === null ? null : digitsOfComposed(composed));
    } catch {
      observe('composed', 'threw');
      observe('check-digits', 'threw');
    }
  },
  check: (_plan, observations, expected) =>
    differs('check-digits', 'compose-check-digits', observedValue(observations, 'check-digits'), expected) ?? pass,
  calibrations: [
    {
      name: 'wrong-digits',
      law: 'compose-check-digits',
      history: { constructed: 'be-digits' },
      corrupt: trace => trace.map(observation => (observation.checkpoint === 'check-digits' ? { ...observation, value: '00' } : observation)),
    },
  ],
  owns: ['src/iban.ts#composeIBAN'],
});

interface FriendlyHistory {
  readonly present: boolean;
  readonly separator: string;
  readonly text: string;
}

const expectedFriendly = (plan: FriendlyHistory): string | null => {
  if (!plan.present) return null;
  const value = electronic(plan.text);
  const groups: Array<string> = [];
  for (let index = 0; index < value.length; index += 4) groups.push(value.slice(index, index + 4));
  return groups.join(plan.separator);
};

oracleProperty({
  id: 'friendly-literal',
  law: {
    statement:
      'For every optional input string and every separator string, friendlyFormatIBAN returns the electronic form grouped in blocks of four joined by the separator literally, and Option.none stays Option.none.',
    authority: 'packages/effect-iban/src/iban.ts:368 "Group an IBAN in blocks of four, separated by separator (default a space)".',
    limits: 'Lone surrogates are outside the string grammar; grouping is by UTF-16 code unit, matching String.slice.',
  },
  histories: {
    arbitrary: fc.record({
      present: fc.boolean(),
      separator: fc.string({ maxLength: 6, unit: 'binary' }),
      text: fc.string({ maxLength: 32, unit: 'binary' }),
    }),
    states: ['none-input', 'empty-text', 'dollar-separator', 'newline-text'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      { name: 'missing-input', enters: ['none-input'], build: (generated): FriendlyHistory => ({ ...generated, present: false }) },
      {
        name: 'empty-input',
        enters: ['empty-text'],
        build: (generated): FriendlyHistory => ({ ...generated, present: true, separator: '-', text: '' }),
      },
      {
        name: 'dollar-separator',
        enters: ['dollar-separator'],
        build: (generated): FriendlyHistory => ({ ...generated, present: true, separator: '$1', text: 'NL91ABNA0417164300' }),
      },
      {
        name: 'newline-text',
        enters: ['newline-text'],
        build: (generated): FriendlyHistory => ({ ...generated, present: true, separator: '-', text: 'NL91\nABNA0417164300' }),
      },
    ],
  },
  model: plan => expectedFriendly(plan),
  reached: plan => {
    const states: Array<string> = [];
    if (!plan.present) states.push('none-input');
    if (plan.present && plan.text === '') states.push('empty-text');
    if (plan.separator.includes('$')) states.push('dollar-separator');
    if (plan.text.includes('\n')) states.push('newline-text');
    return states;
  },
  driver: (plan, observe) => {
    try {
      const input = plan.present ? Option.some(plan.text) : Option.none();
      observe('formatted', Option.getOrNull(Effect.runSync(Iban.friendlyFormatIBAN(input, plan.separator))));
    } catch {
      observe('formatted', 'threw');
    }
  },
  check: (_plan, observations, expected) => differs('formatted', 'friendly-literal', observedValue(observations, 'formatted'), expected) ?? pass,
  calibrations: [
    {
      name: 'pattern-expanded',
      law: 'friendly-literal',
      history: { constructed: 'dollar-separator' },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'formatted' ? { ...observation, value: 'NL91NL91ABNAABNA041704171643164300' } : observation
        ),
    },
  ],
  owns: ['src/iban.ts#friendlyFormatIBAN'],
});

interface TextHistory {
  readonly text: string;
}

const expectedConversion = (text: string): string =>
  [...text]
    .map(character => {
      if (character >= 'A' && character <= 'Z') return String(character.charCodeAt(0) - 55);
      if (character >= 'a' && character <= 'z') return String(character.charCodeAt(0) - 87);
      return character;
    })
    .join('');

oracleProperty({
  id: 'letter-conversion',
  law: {
    statement:
      'For every string, replaceCharacterWithCode maps A-Z and a-z to their values 10-35 and leaves digits and every other character unchanged.',
    authority:
      'packages/effect-iban/src/checksums.ts:28 "A = 10, ..., Z = 35, leaving digits and other characters as they are". Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: lowercase letters map like uppercase.',
    limits: 'Lone surrogates are outside the string grammar; conversion is per code point.',
  },
  histories: {
    arbitrary: fc.record({ text: fc.string({ maxLength: 24, unit: 'binary' }) }),
    states: ['lowercase-letter', 'high-punctuation'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      { name: 'mixed-case', enters: ['lowercase-letter'], build: (generated): TextHistory => ({ ...generated, text: 'aAzZ09_' }) },
      { name: 'high-punctuation', enters: ['high-punctuation'], build: (generated): TextHistory => ({ ...generated, text: '_~é.`[]' }) },
    ],
  },
  model: plan => expectedConversion(plan.text),
  reached: plan => {
    const states: Array<string> = [];
    if (/[a-z]/.test(plan.text)) states.push('lowercase-letter');
    if (/[^\w\s]/.test(plan.text) && /[A-Z]|[a-z]/.test(plan.text)) states.push('high-punctuation');
    if (/[_~é.`\[\]]/.test(plan.text)) states.push('high-punctuation');
    return [...new Set(states)];
  },
  driver: (plan, observe) => {
    try {
      observe('converted', Iban.Checksums.replaceCharacterWithCode(plan.text));
    } catch {
      observe('converted', 'threw');
    }
  },
  check: (_plan, observations, expected) => differs('converted', 'letter-conversion', observedValue(observations, 'converted'), expected) ?? pass,
  calibrations: [
    {
      name: 'underscore-converted',
      law: 'letter-conversion',
      history: { constructed: 'high-punctuation' },
      corrupt: trace => trace.map(observation => (observation.checkpoint === 'converted' ? { ...observation, value: '40~6040.3638' } : observation)),
    },
  ],
  owns: ['src/checksums.ts#replaceCharacterWithCode'],
});

interface MixedHistory {
  readonly countryIndex: number;
  readonly countryOverride: string;
  readonly picks: ReadonlyArray<number>;
  readonly present: boolean;
  readonly separator: string;
  readonly tamper: number;
  readonly text: string;
}

interface MixedPlan extends ComposePlan {
  readonly present: boolean;
  readonly separator: string;
  readonly text: string;
}

oracleProperty({
  id: 'no-defects',
  law: {
    statement:
      'For every generated input, composeIBAN, friendlyFormatIBAN, and replaceCharacterWithCode return their Effect, Option, or string results without throwing.',
    authority:
      'packages/effect-iban/src/iban.ts:265 "The result is always a value, never a failure"; README.md:40 "every operation returns Effect, absent values are Option".',
    limits: 'Defects are production throws and Effect deaths observed by the driver; wrong values are the other laws.',
  },
  histories: {
    arbitrary: fc.record({
      countryIndex: fc.nat({ max: 500 }),
      countryOverride: fc.constantFrom('', 'ZZ', 'missing'),
      present: fc.boolean(),
      picks: fc.array(fc.nat({ max: 999 }), { maxLength: 48 }),
      separator: fc.string({ maxLength: 6, unit: 'binary' }),
      tamper: fc.nat({ max: 3 }),
      text: fc.string({ maxLength: 24, unit: 'binary' }),
    }),
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      {
        name: 'mixed-inputs',
        enters: [],
        build: (generated): MixedHistory => ({
          ...generated,
          countryIndex: beIndex,
          countryOverride: '',
          picks: digits('539007547035'),
          present: true,
          separator: '$1',
          tamper: 0,
          text: 'aZ_9',
        }),
      },
    ],
  },
  resolve: (history: MixedHistory): MixedPlan => ({
    ...resolveCompose(history),
    present: history.present,
    separator: history.separator,
    text: history.text,
  }),
  model: () => null,
  driver: (plan, observe) => {
    let threw: string | null = null;
    try {
      Effect.runSync(Iban.composeIBAN(paramsFor(plan)));
    } catch (error) {
      threw = `composeIBAN: ${error instanceof Error ? error.message : String(error)}`;
    }
    if (threw === null) {
      try {
        const input = plan.present ? Option.some(plan.text) : Option.none();
        Effect.runSync(Iban.friendlyFormatIBAN(input, plan.separator));
        Iban.Checksums.replaceCharacterWithCode(plan.text);
      } catch (error) {
        threw = `format-or-convert: ${error instanceof Error ? error.message : String(error)}`;
      }
    }
    observe('threw', threw);
  },
  check: (_plan, observations, expected) => differs('threw', 'no-defects', observedValue(observations, 'threw'), expected) ?? pass,
  calibrations: [
    {
      name: 'planted-throw',
      law: 'no-defects',
      history: { constructed: 'mixed-inputs' },
      corrupt: trace => trace.map(observation => (observation.checkpoint === 'threw' ? { ...observation, value: 'composeIBAN: boom' } : observation)),
    },
  ],
  owns: ['src/iban.ts#composeIBAN', 'src/iban.ts#friendlyFormatIBAN', 'src/checksums.ts#replaceCharacterWithCode'],
});

const EXTRACT_CODES = ['AD', 'BE', 'CH', 'DE', 'ES', 'FI', 'FR', 'IS', 'KZ', 'LI', 'LV', 'MU', 'NL', 'RO', 'SI'] as const;

interface ExtractSpec {
  readonly bank: readonly [number, number] | null;
  readonly branch: readonly [number, number] | null;
  readonly account: readonly [number, number] | null;
}

// Identifier segments inside the BBAN (0-based, both ends inclusive), from the
// SWIFT registry positions in the bundled registry text.
const EXTRACT_SPECS: Readonly<Record<string, ExtractSpec>> = {
  AD: { bank: [0, 3], branch: [4, 7], account: [8, 19] },
  BE: { bank: [0, 2], branch: null, account: [3, 11] },
  CH: { bank: [0, 4], branch: null, account: [5, 16] },
  DE: { bank: [0, 7], branch: null, account: [8, 17] },
  ES: { bank: [0, 3], branch: [4, 7], account: [8, 19] },
  FI: { bank: [0, 2], branch: null, account: [3, 13] },
  FR: { bank: [0, 4], branch: null, account: [5, 22] },
  IS: { bank: [0, 1], branch: [2, 3], account: [4, 21] },
  KZ: { bank: [0, 2], branch: null, account: [3, 15] },
  LI: { bank: [0, 4], branch: null, account: [5, 16] },
  LV: { bank: [0, 3], branch: null, account: [4, 16] },
  MU: { bank: [0, 5], branch: [6, 7], account: [8, 25] },
  NL: { bank: [0, 3], branch: null, account: [4, 13] },
  RO: { bank: [0, 3], branch: null, account: [4, 19] },
  SI: { bank: [0, 4], branch: null, account: [5, 14] },
};

interface ExtractHistory {
  readonly picks: ReadonlyArray<number>;
  readonly specIndex: number;
  readonly tamper: number;
}

interface ExtractPlan {
  readonly code: string;
  readonly iban: string;
}

interface ExtractExpected {
  readonly accountNumber: string | null;
  readonly bankIdentifier: string | null;
  readonly bban: string | null;
  readonly branchIdentifier: string | null;
  readonly countryCode: string | null;
  readonly iban: string;
  readonly valid: boolean;
}

const resolveExtract = (history: ExtractHistory): ExtractPlan => {
  const code = EXTRACT_CODES[history.specIndex % EXTRACT_CODES.length]!;
  const spec = specByCode.get(code)!;
  const bban = electronic(tamperBban(buildBban(spec, history.picks), history.tamper));
  const digits = independentCheckDigits(code, bban) ?? '00';
  return { code, iban: `${code}${digits}${bban}` };
};

const isQrPlan = (plan: ExtractPlan): boolean => (plan.code === 'CH' || plan.code === 'LI') && /^3[0-1][0-9]{3}$/.test(plan.iban.slice(4, 9));

const expectedExtract = (plan: ExtractPlan, allowQr = true): ExtractExpected => {
  const spec = specByCode.get(plan.code);
  const extract = EXTRACT_SPECS[plan.code];
  const bban = plan.iban.slice(4);
  const checkDigits = plan.iban.slice(2, 4);
  const checksumOk = /^[0-9]{2}$/.test(checkDigits) && mod97Big(`${bban}${plan.code}${checkDigits}`) === 1n;
  const valid =
    spec !== undefined &&
    extract !== undefined &&
    plan.iban.length === spec.chars &&
    new RegExp(spec.regexp).test(bban) &&
    (spec.national === null || nationalCheck(spec.national, bban)) &&
    (allowQr || !isQrPlan(plan)) &&
    checksumOk;
  if (!valid || extract === undefined) {
    return {
      accountNumber: null,
      bankIdentifier: null,
      bban: null,
      branchIdentifier: null,
      countryCode: null,
      iban: electronic(plan.iban),
      valid: false,
    };
  }
  const slice = (value: string, range: readonly [number, number] | null): string | null =>
    range === null ? null : value.slice(range[0], range[1] + 1);
  return {
    accountNumber: slice(bban, extract.account),
    bankIdentifier: slice(bban, extract.bank),
    bban,
    branchIdentifier: slice(bban, extract.branch),
    countryCode: plan.code,
    iban: plan.iban,
    valid: true,
  };
};

const expectedSlices = (plan: ExtractPlan): { accountNumber: string | null; bankIdentifier: string | null; branchIdentifier: string | null } => {
  const extract = EXTRACT_SPECS[plan.code];
  if (extract === undefined) return { accountNumber: null, bankIdentifier: null, branchIdentifier: null };
  const bban = plan.iban.slice(4);
  const slice = (value: string, range: readonly [number, number] | null): string | null =>
    range === null ? null : value.slice(range[0], range[1] + 1);
  return {
    accountNumber: slice(bban, extract.account),
    bankIdentifier: slice(bban, extract.bank),
    branchIdentifier: slice(bban, extract.branch),
  };
};

oracleProperty({
  id: 'extract-identifiers',
  law: {
    statement:
      'For every IBAN over the fifteen extraction countries, extractIBAN reports valid with the BBAN bank, branch, and account segments when the IBAN is valid and QR-IBANs are allowed, and reports no identifiers when it is not.',
    authority:
      'packages/effect-iban/src/iban.ts:392 "Split an IBAN into country code, BBAN and the identifiers. Invalid IBANs come back with valid: false and no identifiers"; identifier positions in the bundled SWIFT registry text, in BBAN coordinates. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: the six whole-IBAN account ranges are a data bug.',
    limits: 'Fifteen countries only; identifier segments for the rest of the registry are a later oracle.',
  },
  histories: {
    arbitrary: fc.record({ picks: fc.array(fc.nat({ max: 999 }), { maxLength: 48 }), specIndex: fc.nat({ max: 500 }), tamper: fc.nat({ max: 3 }) }),
    states: ['extract-valid', 'extract-invalid', 'qr-iban'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      {
        name: 'be-valid',
        enters: ['extract-valid'],
        build: (generated): ExtractHistory => ({ ...generated, picks: digits('539007547034'), specIndex: EXTRACT_CODES.indexOf('BE'), tamper: 0 }),
      },
      {
        name: 'fi-valid',
        enters: ['extract-valid'],
        build: (generated): ExtractHistory => ({ ...generated, picks: digits('67170975242988'), specIndex: EXTRACT_CODES.indexOf('FI'), tamper: 0 }),
      },
      {
        name: 'ch-qr-valid',
        enters: ['extract-valid', 'qr-iban'],
        build: (generated): ExtractHistory => ({
          ...generated,
          picks: digits('31999123000889012'),
          specIndex: EXTRACT_CODES.indexOf('CH'),
          tamper: 0,
        }),
      },
      {
        name: 'li-qr-valid',
        enters: ['extract-valid', 'qr-iban'],
        build: (generated): ExtractHistory => ({
          ...generated,
          picks: digits('30000123456789012'),
          specIndex: EXTRACT_CODES.indexOf('LI'),
          tamper: 0,
        }),
      },
      {
        name: 'ch-nonqr-valid',
        enters: ['extract-valid'],
        build: (generated): ExtractHistory => ({
          ...generated,
          picks: digits('12345678901234567'),
          specIndex: EXTRACT_CODES.indexOf('CH'),
          tamper: 0,
        }),
      },
      {
        name: 'nl-invalid',
        enters: ['extract-invalid'],
        build: (generated): ExtractHistory => ({
          ...generated,
          picks: [0, 1, 2, 27, 0, 4, 1, 7, 1, 6, 4, 3, 0, 0],
          specIndex: EXTRACT_CODES.indexOf('NL'),
          tamper: 2,
        }),
      },
    ],
  },
  resolve: resolveExtract,
  model: plan => ({
    extracted: expectedExtract(plan),
    extractedNoqr: expectedExtract(plan, false),
    slices: expectedSlices(plan),
  }),
  reached: plan => {
    const expected = expectedExtract(plan);
    const states: Array<string> = [expected.valid ? 'extract-valid' : 'extract-invalid'];
    if (expected.valid && isQrPlan(plan)) states.push('qr-iban');
    return states;
  },
  driver: (plan, observe) => {
    const formatExtracted = (extracted: Iban.ExtractIBANResult) => ({
      accountNumber: Option.getOrNull(extracted.accountNumber),
      bankIdentifier: Option.getOrNull(extracted.bankIdentifier),
      bban: Option.getOrNull(extracted.bban),
      branchIdentifier: Option.getOrNull(extracted.branchIdentifier),
      countryCode: Option.getOrNull(extracted.countryCode),
      iban: Option.getOrNull(extracted.iban),
      valid: extracted.valid,
    });
    try {
      observe('extracted', formatExtracted(Effect.runSync(Iban.extractIBAN(Option.some(plan.iban)))));
      observe('extracted-noqr', formatExtracted(Effect.runSync(Iban.extractIBAN(Option.some(plan.iban), { allowQRIBAN: false }))));
    } catch {
      observe('extracted', 'threw');
      observe('extracted-noqr', 'threw');
      observe('slices', 'threw');
      return;
    }
    try {
      const spec = EXTRACT_SPECS[plan.code]!;
      const bban = plan.iban.slice(4);
      const rangeText = (range: readonly [number, number]): string => `${range[0]}-${range[1]}`;
      observe('slices', {
        accountNumber: spec.account === null ? null : Option.getOrNull(Iban.sliceIdentifierRange(bban, rangeText(spec.account))),
        bankIdentifier: spec.bank === null ? null : Option.getOrNull(Iban.sliceIdentifierRange(bban, rangeText(spec.bank))),
        branchIdentifier: spec.branch === null ? null : Option.getOrNull(Iban.sliceIdentifierRange(bban, rangeText(spec.branch))),
      });
    } catch {
      observe('slices', 'threw');
    }
  },
  check: (_plan, observations, expected) =>
    differs('extracted', 'extract-identifiers', observedValue(observations, 'extracted'), expected.extracted) ??
    differs('extracted-noqr', 'extract-identifiers', observedValue(observations, 'extracted-noqr'), expected.extractedNoqr) ??
    differs('slices', 'extract-identifiers', observedValue(observations, 'slices'), expected.slices) ??
    pass,
  calibrations: [
    {
      name: 'whole-iban-account',
      law: 'extract-identifiers',
      history: { constructed: 'be-valid' },
      corrupt: trace =>
        trace.map(observation => {
          if (observation.checkpoint !== 'extracted') return observation;
          const value = observation.value as ExtractExpected;
          return { ...observation, value: { ...value, accountNumber: value.iban } };
        }),
    },
  ],
  owns: ['src/iban.ts#extractIBAN'],
  work: { ratio: 1 },
});

interface IssueEntry {
  readonly expected: string | null;
  readonly message: string;
  readonly path: ReadonlyArray<string>;
}

interface ModelSpecView {
  readonly chars: number | undefined;
  readonly forced: boolean | null;
  readonly national: NationalKind | null;
  readonly regexp: string | undefined;
}

const defaultSpecView = (code: string): ModelSpecView | undefined => {
  const spec = specByCode.get(code);
  return spec === undefined ? undefined : { chars: spec.chars, forced: null, national: spec.national, regexp: spec.regexp };
};

const isQrInput = (input: string): boolean => {
  const value = electronic(input);
  return (value.slice(0, 2) === 'CH' || value.slice(0, 2) === 'LI') && /^3[0-1][0-9]{3}$/.test(value.slice(4, 9));
};

const independentChecksumValid = (input: string): boolean => {
  const checkDigits = input.slice(2, 4);
  return /^[0-9]{2}$/.test(checkDigits) && mod97Big(`${input.slice(4)}${input.slice(0, 2)}${checkDigits}`) === 1n;
};

// DECISION (Floryan Simar, GitHub TheYoxy, 2026-12-14): missing input reports
// 'No IBAN provided' like empty input. Empty input stays exclusive by decision.
function modelIssues(
  input: string | undefined,
  allowQr: boolean,
  viewFor: (code: string) => ModelSpecView | undefined = defaultSpecView
): ReadonlyArray<IssueEntry> {
  const value = input === undefined ? undefined : electronic(input);
  if (value === undefined || value === '') return [{ expected: null, message: 'No IBAN provided', path: [] }];
  const issues: Array<IssueEntry> = [];
  const countryCode = value.slice(0, 2);
  const view = viewFor(countryCode);
  if (view === undefined || view.regexp === undefined || view.chars === undefined) {
    issues.push({ expected: 'a country with IBAN rules', message: `Unknown IBAN country "${countryCode}"`, path: ['countryCode'] });
  }
  if (view?.chars !== undefined && view.chars !== value.length) {
    issues.push({
      expected: `${view.chars} characters`,
      message: `Wrong IBAN length: expected ${view.chars} characters, got ${value.length}`,
      path: ['value'],
    });
  }
  const bban = value.slice(4);
  if (view?.regexp !== undefined && !new RegExp(view.regexp).test(bban)) {
    issues.push({ expected: view.regexp ?? null, message: 'Wrong BBAN format', path: ['bban'] });
  }
  if (view !== undefined) {
    const nationalOk = view.forced ?? (view.national === null ? true : nationalCheck(view.national, bban));
    const hasNational = view.forced !== null || view.national !== null;
    if (hasNational && !nationalOk) {
      issues.push({ expected: 'a BBAN that satisfies the national check digits', message: 'Wrong account, bank or branch checksum', path: ['bban'] });
    }
  }
  if (!/^[0-9]{2}$/.test(value.slice(2, 4))) {
    issues.push({ expected: 'two digits', message: 'Check digits must be two numbers', path: ['checkDigits'] });
  }
  if (!independentChecksumValid(value)) {
    issues.push({ expected: null, message: 'Wrong IBAN checksum', path: ['checkDigits'] });
  }
  if (!allowQr && isQrInput(value)) {
    issues.push({ expected: null, message: 'QR-IBAN is not allowed', path: ['bban'] });
  }
  return issues;
}

const formatStandard = SchemaIssue.makeFormatterStandardSchemaV1();

const stdEntries = (entries: ReadonlyArray<IssueEntry>) => entries.map(({ message, path }) => ({ message, path }));

const flattenRawIssues = (issue: SchemaIssue.Issue, path: ReadonlyArray<string> = []): ReadonlyArray<IssueEntry> => {
  switch (issue._tag) {
    case 'Composite':
      return issue.issues.flatMap(child => flattenRawIssues(child, path));
    case 'Filter':
      return flattenRawIssues(issue.issue, path);
    case 'Pointer':
      return flattenRawIssues(issue.issue, [...path, ...issue.path.map(part => String(part))]);
    case 'InvalidValue': {
      const annotations = issue.annotations as Readonly<Record<string, unknown>>;
      return [
        {
          expected: typeof annotations['expected'] === 'string' ? annotations['expected'] : null,
          message: typeof annotations['message'] === 'string' ? annotations['message'] : '',
          path,
        },
      ];
    }
    default:
      return [{ expected: null, message: '', path }];
  }
};

const observedIssues = (issue: Option.Option<SchemaIssue.Issue>): ReadonlyArray<{ message: string; path: ReadonlyArray<string> }> =>
  Option.isNone(issue)
    ? []
    : formatStandard(issue.value).issues.map(entry => ({ message: entry.message, path: (entry.path ?? []).map(part => String(part)) }));

const runObservedIssues = (
  input: Option.Option<string>,
  options?: Iban.IBANOptions
): ReadonlyArray<{ message: string; path: ReadonlyArray<string> }> | 'threw' => {
  try {
    return observedIssues(Effect.runSync(Iban.validateIBAN(input, options)));
  } catch {
    return 'threw';
  }
};

interface ValidateHistory {
  readonly allowQr: boolean;
  readonly countryIndex: number;
  readonly inputMode: number;
  readonly picks: ReadonlyArray<number>;
  readonly rawText: string;
  readonly specialIndex: number;
  readonly tamper: number;
}

interface ValidatePlan {
  readonly allowQr: boolean;
  readonly input: string | undefined;
}

const SPECIAL_INPUTS = ['', 'ZZ91ABNA0417164300', 'NL', '..'] as const;

const structuredIban = (countryIndex: number, picks: ReadonlyArray<number>, tamper: number): string => {
  const spec = SPEC[countryIndex % SPEC.length]!;
  const bban = electronic(tamperBban(buildBban(spec, picks), tamper));
  return `${spec.code}${independentCheckDigits(spec.code, bban) ?? '00'}${bban}`;
};

const resolveValidate = (history: ValidateHistory): ValidatePlan => {
  const structured = structuredIban(history.countryIndex, history.picks, history.tamper);
  switch (history.inputMode % 6) {
    case 1:
      return { allowQr: history.allowQr, input: history.rawText };
    case 2:
      return { allowQr: history.allowQr, input: structured.toLowerCase() };
    case 3: {
      const separator = (history.picks[0] ?? 0) % 2 === 0 ? ' ' : '-';
      const groups: Array<string> = [];
      for (let index = 0; index < structured.length; index += 4) groups.push(structured.slice(index, index + 4));
      return { allowQr: history.allowQr, input: groups.join(separator) };
    }
    case 4:
      return { allowQr: history.allowQr, input: SPECIAL_INPUTS[history.specialIndex % SPECIAL_INPUTS.length]! };
    case 5:
      return { allowQr: history.allowQr, input: undefined };
    default:
      return { allowQr: history.allowQr, input: structured };
  }
};

const validateArbitrary = fc.record({
  allowQr: fc.boolean(),
  countryIndex: fc.nat({ max: 500 }),
  inputMode: fc.nat({ max: 5 }),
  picks: fc.array(fc.nat({ max: 999 }), { maxLength: 48 }),
  rawText: fc.string({ maxLength: 24, unit: 'binary' }),
  specialIndex: fc.nat({ max: 3 }),
  tamper: fc.nat({ max: 3 }),
});

const validateReached = (plan: ValidatePlan): ReadonlyArray<string> => {
  if (plan.input === undefined) return ['no-input'];
  if (plan.input === '') return ['empty-input'];
  const issues = modelIssues(plan.input, plan.allowQr);
  if (issues.length === 0) return ['valid'];
  const states: Array<string> = [];
  if (issues.some(issue => issue.message.startsWith('Unknown IBAN country'))) states.push('unknown-country');
  if (!plan.allowQr && isQrInput(plan.input)) states.push('qr-iban');
  return states;
};

const chSpecIndex = SPEC.findIndex(spec => spec.code === 'CH');

const validateConstructed = [
  {
    name: 'valid-nl',
    enters: ['valid'],
    build: (generated: ValidateHistory): ValidateHistory => ({
      ...generated,
      allowQr: true,
      countryIndex: nlIndex,
      inputMode: 0,
      picks: [0, 1, 2, 27, 0, 4, 1, 7, 1, 6, 4, 3, 0, 0],
      tamper: 0,
    }),
  },
  { name: 'missing-input', enters: ['no-input'], build: (generated: ValidateHistory): ValidateHistory => ({ ...generated, inputMode: 5 }) },
  {
    name: 'empty-input',
    enters: ['empty-input'],
    build: (generated: ValidateHistory): ValidateHistory => ({ ...generated, inputMode: 4, specialIndex: 0 }),
  },
  {
    name: 'unknown-country',
    enters: ['unknown-country'],
    build: (generated: ValidateHistory): ValidateHistory => ({ ...generated, inputMode: 4, specialIndex: 1 }),
  },
  {
    name: 'qr-disallowed',
    enters: ['qr-iban'],
    build: (generated: ValidateHistory): ValidateHistory => ({
      ...generated,
      allowQr: false,
      countryIndex: chSpecIndex,
      inputMode: 0,
      picks: digits('31999123000889012'),
      tamper: 0,
    }),
  },
  {
    // A country-only input leaves the French BBAN empty; empty digits are not 0 modulo 97.
    name: 'fr-empty-bban',
    enters: [],
    build: (generated: ValidateHistory): ValidateHistory => ({ ...generated, inputMode: 1, rawText: 're' }),
  },
  {
    // A two-digit Belgian BBAN leaves the checked head empty; empty digits are not 0 modulo 97 either.
    name: 'be-empty-head',
    enters: [],
    build: (generated: ValidateHistory): ValidateHistory => ({ ...generated, inputMode: 1, rawText: 'BE9797' }),
  },
];

oracleProperty({
  id: 'validate-issues',
  law: {
    statement:
      'For every optional input and allowQRIBAN setting, validateIBAN returns no issue exactly when the model issue list is empty, and otherwise the flattened path-and-message list in check order, with missing input reported as No IBAN provided.',
    authority:
      'packages/effect-iban/src/iban.ts:93 the eight checks and their messages; iban.ts:278 the all-errors decode; iban.spec.ts:214 the expected-message cases. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: missing input unifies to No IBAN provided; empty input remains exclusive to that one issue.',
    limits:
      'Observations are path and message from the standard formatter, not reported-input values inside issue objects. The frozen spec snapshot must be refreshed with registry data changes.',
  },
  histories: {
    arbitrary: validateArbitrary,
    states: ['valid', 'no-input', 'empty-input', 'unknown-country', 'qr-iban'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: validateConstructed,
  },
  resolve: resolveValidate,
  model: plan => ({ issues: stdEntries(modelIssues(plan.input, plan.allowQr)), raw: modelIssues(plan.input, plan.allowQr) }),
  reached: validateReached,
  driver: (plan, observe) => {
    const input = plan.input === undefined ? Option.none() : Option.some(plan.input);
    const options = { allowQRIBAN: plan.allowQr };
    observe('issues', runObservedIssues(input, options));
    try {
      const issue = Effect.runSync(Iban.validateIBAN(input, options));
      observe('issues-raw', Option.isNone(issue) ? [] : flattenRawIssues(issue.value));
    } catch {
      observe('issues-raw', 'threw');
    }
  },
  check: (_plan, observations, expected) =>
    differs('issues', 'validate-issues', observedValue(observations, 'issues'), expected.issues) ??
    differs('issues-raw', 'validate-issues', observedValue(observations, 'issues-raw'), expected.raw) ??
    pass,
  calibrations: [
    {
      name: 'bogus-issue',
      law: 'validate-issues',
      history: { constructed: 'valid-nl' },
      corrupt: trace =>
        trace.map(observation => (observation.checkpoint === 'issues' ? { ...observation, value: [{ message: 'bogus', path: [] }] } : observation)),
    },
  ],
  owns: ['src/iban.ts#validateIBAN'],
  work: { ratio: 1 },
});

const isInvalidIbanError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { readonly _tag?: unknown })._tag === 'InvalidIBAN';

oracleProperty({
  id: 'validation-agreement',
  law: {
    statement:
      'For every raw optional input, isValidIBAN, validateIBAN, parseIBAN and extractIBAN all normalize the input (separators stripped, uppercased) and agree with the model on that electronic form; extractIBAN validity equals parse success.',
    authority:
      'README normalization decision table: every IBAN entry point strips spaces, dashes and dots and uppercases before validating; iban.ts IBANFromString and the isValid/validate decoders all apply that one normalization.',
    limits: 'Parse success is observed as a typed InvalidIBAN failure, never as a thrown defect; defects are the validation-no-defects law.',
  },
  histories: {
    arbitrary: validateArbitrary,
    states: ['valid', 'no-input', 'empty-input', 'unknown-country', 'qr-iban'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: validateConstructed,
  },
  resolve: resolveValidate,
  model: plan => {
    const ok = modelIssues(plan.input, plan.allowQr).length === 0;
    return {
      extractValid: ok,
      isValid: ok,
      parseOk: ok,
      validateNone: ok,
    };
  },
  reached: validateReached,
  driver: (plan, observe) => {
    const input = plan.input === undefined ? Option.none() : Option.some(plan.input);
    const options = { allowQRIBAN: plan.allowQr };
    try {
      let parseOk: boolean | string;
      try {
        Effect.runSync(Iban.parseIBAN(plan.input ?? '', options));
        parseOk = true;
      } catch (error) {
        parseOk = isInvalidIbanError(error) ? false : 'threw';
      }
      observe('agreement', {
        extractValid: Effect.runSync(Iban.extractIBAN(input, options)).valid,
        isValid: Effect.runSync(Iban.isValidIBAN(input, options)),
        parseOk,
        validateNone: Option.isNone(Effect.runSync(Iban.validateIBAN(input, options))),
      });
    } catch {
      observe('agreement', 'threw');
    }
  },
  check: (_plan, observations, expected) => differs('agreement', 'validation-agreement', observedValue(observations, 'agreement'), expected) ?? pass,
  calibrations: [
    {
      name: 'disagreement',
      law: 'validation-agreement',
      history: { constructed: 'valid-nl' },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'agreement'
            ? { ...observation, value: { extractValid: true, isValid: false, parseOk: true, validateNone: true } }
            : observation
        ),
    },
  ],
  owns: ['src/iban.ts#isValidIBAN', 'src/iban.ts#parseIBAN', 'src/iban.ts#extractIBAN'],
});

const rangeEndpoint = (range: string): readonly [number, number] => {
  const [from = '0', to = '0'] = range.split('-');
  return [Number(from), Number(to)];
};

const sliceByRangeText = (value: string, range: string | null): string | null => {
  if (range === null) return null;
  const [from, to] = rangeEndpoint(range);
  return value.slice(from, to + 1);
};

type RangeRow = readonly [string, string | null, string | null, string | null];

// Frozen identifier ranges from the bundled registry data (post-fix values).
const RANGE_ROWS: ReadonlyArray<RangeRow> = [
  ['AD', '0-3', '4-7', '8-19'],
  ['AE', '0-2', null, '3-18'],
  ['AL', '0-2', '3-7', '8-23'],
  ['AO', null, null, null],
  ['AT', '0-4', null, '5-15'],
  ['AX', null, null, null],
  ['AZ', '0-3', null, '4-23'],
  ['BA', '0-2', '3-5', '6-15'],
  ['BE', '0-2', null, '3-11'],
  ['BF', null, null, null],
  ['BG', '0-3', '4-7', '8-17'],
  ['BH', '0-3', null, '4-17'],
  ['BI', '0-4', '5-9', '10-22'],
  ['BJ', null, null, null],
  ['BL', null, null, null],
  ['BR', '0-7', '8-12', '13-24'],
  ['BY', '0-3', null, '4-23'],
  ['CF', null, null, null],
  ['CG', null, null, null],
  ['CH', '0-4', null, '5-16'],
  ['CI', null, null, null],
  ['CM', null, null, null],
  ['CR', '0-3', null, '4-17'],
  ['CV', null, null, null],
  ['CY', '0-2', '3-7', '8-23'],
  ['CZ', '0-3', null, '4-19'],
  ['DE', '0-7', null, '8-17'],
  ['DJ', '0-4', '5-9', '10-22'],
  ['DK', '0-3', null, '4-13'],
  ['DO', '0-3', null, '4-23'],
  ['DZ', null, null, null],
  ['EE', '0-1', null, '2-15'],
  ['EG', '0-3', '4-7', '8-24'],
  ['ES', '0-3', '4-7', '8-19'],
  ['FI', '0-2', null, '3-13'],
  ['FK', '0-1', null, '2-13'],
  ['FO', '0-3', null, '4-13'],
  ['FR', '0-4', null, '5-22'],
  ['GA', null, null, null],
  ['GB', '0-3', '4-9', '10-17'],
  ['GE', '0-1', null, '2-17'],
  ['GF', null, null, null],
  ['GI', '0-3', null, '4-18'],
  ['GL', '0-3', null, '4-13'],
  ['GP', null, null, null],
  ['GQ', null, null, null],
  ['GR', '0-2', '3-6', '7-22'],
  ['GT', '0-3', null, '4-23'],
  ['GW', null, null, null],
  ['HN', '0-3', null, '4-23'],
  ['HR', '0-6', null, '7-16'],
  ['HU', '0-2', '3-6', '7-23'],
  ['IE', '0-3', '4-9', '10-17'],
  ['IL', '0-2', '3-5', '6-18'],
  ['IQ', '0-3', '4-6', '7-18'],
  ['IR', null, null, null],
  ['IS', '0-1', '2-3', '4-21'],
  ['IT', '1-5', '6-10', '11-22'],
  ['JO', '0-3', '4-7', '8-25'],
  ['KM', null, null, null],
  ['KW', '0-3', null, '4-25'],
  ['KZ', '0-2', null, '3-15'],
  ['LB', '0-3', null, '4-23'],
  ['LC', '0-3', null, '4-27'],
  ['LI', '0-4', null, '5-16'],
  ['LT', '0-4', null, '5-15'],
  ['LU', '0-2', null, '3-15'],
  ['LV', '0-3', null, '4-16'],
  ['LY', '0-2', '3-5', '6-20'],
  ['MA', null, null, null],
  ['MC', '0-4', '5-9', '10-22'],
  ['MD', '0-1', null, '2-19'],
  ['ME', '0-2', null, '3-17'],
  ['MF', null, null, null],
  ['MG', null, null, null],
  ['MK', '0-2', null, '3-14'],
  ['ML', null, null, null],
  ['MN', '0-3', null, '4-15'],
  ['MQ', null, null, null],
  ['MR', '0-4', '5-9', '10-22'],
  ['MT', '0-3', '4-8', '9-26'],
  ['MU', '0-5', '6-7', '8-25'],
  ['MZ', null, null, null],
  ['NC', null, null, null],
  ['NE', null, null, null],
  ['NI', '0-3', null, '4-23'],
  ['NL', '0-3', null, '4-13'],
  ['NO', '0-3', null, '4-10'],
  ['OM', '0-2', null, '3-18'],
  ['PF', null, null, null],
  ['PK', '0-3', null, '4-19'],
  ['PL', '0-7', null, '8-23'],
  ['PM', null, null, null],
  ['PS', '0-3', null, '4-24'],
  ['PT', '0-3', null, '8-18'],
  ['QA', '0-3', null, '4-24'],
  ['RE', null, null, null],
  ['RO', '0-3', null, '4-19'],
  ['RS', '0-2', null, '3-17'],
  ['RU', '0-8', '9-13', '14-28'],
  ['SA', '0-1', null, '2-19'],
  ['SC', '0-5', '6-7', '8-23'],
  ['SD', '0-1', null, '2-13'],
  ['SE', '0-2', null, '3-19'],
  ['SI', '0-4', null, '5-14'],
  ['SK', '0-3', null, '4-19'],
  ['SM', '1-5', '6-10', '11-22'],
  ['SN', null, null, null],
  ['SO', '0-3', '4-6', '7-18'],
  ['ST', '0-3', '4-7', '8-20'],
  ['SV', '0-3', null, '4-23'],
  ['TD', null, null, null],
  ['TF', null, null, null],
  ['TG', null, null, null],
  ['TL', '0-2', null, '3-18'],
  ['TN', '0-1', '2-4', '5-19'],
  ['TR', '0-4', null, '5-21'],
  ['UA', '0-5', null, '6-24'],
  ['VA', '0-2', null, '3-17'],
  ['VG', '0-3', null, '4-19'],
  ['WF', null, null, null],
  ['XK', '0-1', '2-3', '4-15'],
  ['YE', '0-3', '4-7', '8-25'],
  ['YT', null, null, null],
];

const rangeByCode = new Map(RANGE_ROWS.map(row => [row[0]!, { account: row[3]!, bank: row[1]!, branch: row[2]! }] as const));

interface ParseHistory {
  readonly countryIndex: number;
  readonly picks: ReadonlyArray<number>;
  readonly tamper: number;
}

interface ParsePlan {
  readonly iban: string;
}

const parseFieldsModel = (iban: string) => {
  if (modelIssues(iban, true).length > 0) return { ok: false as const };
  const ranges = rangeByCode.get(iban.slice(0, 2));
  const bban = iban.slice(4);
  const fields = {
    accountNumber: ranges === undefined ? null : sliceByRangeText(bban, ranges.account),
    bankIdentifier: ranges === undefined ? null : sliceByRangeText(bban, ranges.bank),
    branchIdentifier: ranges === undefined ? null : sliceByRangeText(bban, ranges.branch),
    bban,
    checkDigits: iban.slice(2, 4),
    countryCode: iban.slice(0, 2),
    value: iban,
  };
  return { encoded: fields, fields, ok: true as const };
};

oracleProperty({
  id: 'parse-fields',
  law: {
    statement:
      'For every successful parse, the decoded IBAN fields and the encoded struct equal the model slices of the electronic IBAN under the frozen range snapshot.',
    authority:
      'packages/effect-iban/src/iban.ts:74 the IBAN fields; iban.ts:181 the slicing transform over country, check digits, BBAN, and identifier ranges.',
    limits:
      'Range rows are frozen from the bundled registry data; a registry refresh updates them in the same change. The IBANFromString encode direction stays unreachable through public schemas.',
  },
  histories: {
    arbitrary: fc.record({
      countryIndex: fc.nat({ max: 500 }),
      picks: fc.array(fc.nat({ max: 999 }), { maxLength: 48 }),
      tamper: fc.nat({ max: 3 }),
    }),
    states: ['parse-ok', 'parse-fail'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      {
        name: 'be-parse-ok',
        enters: ['parse-ok'],
        build: (generated: ParseHistory): ParseHistory => ({ ...generated, countryIndex: beIndex, picks: digits('539007547034'), tamper: 0 }),
      },
      {
        name: 'be-parse-fail',
        enters: ['parse-fail'],
        build: (generated: ParseHistory): ParseHistory => ({ ...generated, countryIndex: beIndex, picks: digits('539007547034'), tamper: 2 }),
      },
    ],
  },
  resolve: (history: ParseHistory): ParsePlan => ({ iban: structuredIban(history.countryIndex, history.picks, history.tamper) }),
  model: plan => parseFieldsModel(plan.iban),
  reached: plan => [modelIssues(plan.iban, true).length === 0 ? 'parse-ok' : 'parse-fail'],
  driver: (plan, observe) => {
    try {
      const parsed = Effect.runSync(Iban.parseIBAN(plan.iban));
      observe('parsed', {
        encoded: Schema.encodeSync(Iban.IBAN)(parsed),
        fields: {
          accountNumber: Option.getOrNull(parsed.accountNumber),
          bankIdentifier: Option.getOrNull(parsed.bankIdentifier),
          bban: parsed.bban,
          branchIdentifier: Option.getOrNull(parsed.branchIdentifier),
          checkDigits: parsed.checkDigits,
          countryCode: parsed.countryCode,
          value: parsed.value,
        },
        ok: true,
      });
    } catch (error) {
      observe('parsed', isInvalidIbanError(error) ? { ok: false } : 'threw');
    }
  },
  check: (_plan, observations, expected) => differs('parsed', 'parse-fields', observedValue(observations, 'parsed'), expected) ?? pass,
  calibrations: [
    {
      name: 'whole-iban-account',
      law: 'parse-fields',
      history: { constructed: 'be-parse-ok' },
      corrupt: trace =>
        trace.map(observation => {
          if (observation.checkpoint !== 'parsed') return observation;
          const value = observation.value as { fields: { accountNumber: string | null; value: string }; ok: boolean };
          return { ...observation, value: { ...value, fields: { ...value.fields, accountNumber: value.fields.value } } };
        }),
    },
  ],
  owns: ['src/iban.ts#parseIBAN'],
});

interface BbanHistory {
  readonly bbanVariant: number;
  readonly countryIndex: number;
  readonly countryOverride: string;
  readonly picks: ReadonlyArray<number>;
  readonly presentBban: boolean;
  readonly presentCountry: boolean;
  readonly tamper: number;
}

interface BbanPlan {
  readonly bban: string | undefined;
  readonly countryCode: string | undefined;
}

const group4 = (value: string, separator: string): string => {
  const groups: Array<string> = [];
  for (let index = 0; index < value.length; index += 4) groups.push(value.slice(index, index + 4));
  return groups.join(separator);
};

const resolveBban = (history: BbanHistory): BbanPlan => {
  const spec = SPEC[history.countryIndex % SPEC.length]!;
  let bban = tamperBban(buildBban(spec, history.picks), history.tamper);
  switch (history.bbanVariant % 4) {
    case 1:
      bban = group4(bban, ' ');
      break;
    case 2:
      bban = group4(bban, '.');
      break;
    case 3:
      bban = bban.toLowerCase();
      break;
    default:
      break;
  }
  return {
    bban: history.presentBban ? bban : undefined,
    countryCode: history.presentCountry ? (history.countryOverride === '' ? spec.code : history.countryOverride) : undefined,
  };
};

const modelBbanVerdict = (countryCode: string | undefined, bban: string | undefined): boolean => {
  if (countryCode === undefined || bban === undefined) return false;
  const view = defaultSpecView(electronic(countryCode));
  const normalizedBban = electronic(bban);
  if (view === undefined || view.chars === undefined || view.regexp === undefined) return false;
  if (view.chars - 4 !== normalizedBban.length) return false;
  if (!new RegExp(view.regexp).test(normalizedBban)) return false;
  return view.national === null ? true : nationalCheck(view.national, normalizedBban);
};

oracleProperty({
  id: 'bban-verdict',
  law: {
    statement:
      'For every optional BBAN and country code, isValidBBAN agrees with the independent spec verdict on the normalized values: known rules, exact length, format match, and national check where the country has one.',
    authority:
      'packages/effect-iban/src/iban.ts:216 the BBAN checks including length, format, and national checksum; iban.ts:284 whether the BBAN is valid for the country.',
    limits:
      'Custom registries are the registry-locality law; here the bundled registry and unknown or caseless country codes are judged against the snapshot.',
  },
  histories: {
    arbitrary: fc.record({
      bbanVariant: fc.nat({ max: 3 }),
      countryIndex: fc.nat({ max: 500 }),
      countryOverride: fc.constantFrom('', 'ZZ', 'AF', 'nl'),
      picks: fc.array(fc.nat({ max: 999 }), { maxLength: 48 }),
      presentBban: fc.boolean(),
      presentCountry: fc.boolean(),
      tamper: fc.nat({ max: 3 }),
    }),
    states: ['bban-valid', 'bban-invalid', 'bban-missing'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      {
        name: 'nl-bban-valid',
        enters: ['bban-valid'],
        build: (generated: BbanHistory): BbanHistory => ({
          ...generated,
          bbanVariant: 0,
          countryIndex: nlIndex,
          countryOverride: '',
          picks: [0, 1, 2, 27, 0, 4, 1, 7, 1, 6, 4, 3, 0, 0],
          presentBban: true,
          presentCountry: true,
          tamper: 0,
        }),
      },
      {
        name: 'be-bban-valid',
        enters: ['bban-valid'],
        build: (generated: BbanHistory): BbanHistory => ({
          ...generated,
          bbanVariant: 0,
          countryIndex: beIndex,
          countryOverride: '',
          picks: digits('539007547034'),
          presentBban: true,
          presentCountry: true,
          tamper: 0,
        }),
      },
      { name: 'bban-missing', enters: ['bban-missing'], build: (generated: BbanHistory): BbanHistory => ({ ...generated, presentBban: false }) },
      {
        name: 'bban-invalid',
        enters: ['bban-invalid'],
        build: (generated: BbanHistory): BbanHistory => ({
          ...generated,
          bbanVariant: 0,
          countryIndex: nlIndex,
          countryOverride: '',
          picks: [0, 1, 2, 27, 0, 4, 1, 7, 1, 6, 4, 3, 0, 0],
          presentBban: true,
          presentCountry: true,
          tamper: 2,
        }),
      },
    ],
  },
  resolve: resolveBban,
  model: plan => {
    const verdict = modelBbanVerdict(plan.countryCode, plan.bban);
    return { direct: verdict };
  },
  reached: plan =>
    plan.bban === undefined || plan.countryCode === undefined
      ? ['bban-missing']
      : [modelBbanVerdict(plan.countryCode, plan.bban) ? 'bban-valid' : 'bban-invalid'],
  driver: (plan, observe) => {
    const bban = plan.bban === undefined ? Option.none() : Option.some(plan.bban);
    const country = plan.countryCode === undefined ? Option.none() : Option.some(plan.countryCode);
    try {
      observe('bban-verdict', { direct: Effect.runSync(Iban.isValidBBAN(bban, country)) });
    } catch {
      observe('bban-verdict', 'threw');
    }
  },
  check: (_plan, observations, expected) => differs('bban-verdict', 'bban-verdict', observedValue(observations, 'bban-verdict'), expected) ?? pass,
  calibrations: [
    {
      name: 'verdict-flipped',
      law: 'bban-verdict',
      history: { constructed: 'nl-bban-valid' },
      corrupt: trace =>
        trace.map(observation => (observation.checkpoint === 'bban-verdict' ? { ...observation, value: { direct: false } } : observation)),
    },
  ],
  owns: ['src/iban.ts#isValidBBAN'],
  work: { ratio: 1 },
});

interface RegistryHistory {
  readonly countryIndex: number;
  readonly mutation: number;
  readonly picks: ReadonlyArray<number>;
}

interface RegistryPlan {
  readonly controlIban: string;
  readonly mutation: number;
  readonly targetCode: string;
  readonly targetIban: string;
}

const CONTROL_IBAN = 'NL91ABNA0417164300';

const resolveRegistry = (history: RegistryHistory): RegistryPlan => {
  const spec = SPEC[history.countryIndex % SPEC.length]!;
  const bban = electronic(buildBban(spec, history.picks));
  return {
    controlIban: CONTROL_IBAN,
    mutation: history.mutation % 4,
    targetCode: spec.code,
    targetIban: `${spec.code}${independentCheckDigits(spec.code, bban) ?? '00'}${bban}`,
  };
};

const mutatedViewFor =
  (plan: RegistryPlan) =>
  (code: string): ModelSpecView | undefined => {
    const base = defaultSpecView(code);
    if (code !== plan.targetCode || base === undefined) return base;
    switch (plan.mutation) {
      case 0:
        return { ...base, forced: false };
      case 1:
        return { ...base, forced: true };
      case 2:
        return { ...base, forced: true };
      default:
        return { chars: 18, forced: null, national: null, regexp: undefined };
    }
  };

const buildMutatedRegistry = (plan: RegistryPlan): Iban.CountryRegistry => {
  const registry = Iban.defaultCountryRegistry;
  switch (plan.mutation) {
    case 0:
      return Option.getOrThrow(Iban.withBBANValidation(registry, plan.targetCode, () => false));
    case 1:
      return Option.getOrThrow(Iban.withBBANValidation(registry, plan.targetCode, () => true));
    case 2:
      return Iban.withoutBBANValidation(registry, plan.targetCode);
    default:
      return Iban.withCountry(registry, plan.targetCode, { chars: 18 });
  }
};

oracleProperty({
  id: 'registry-locality',
  law: {
    statement:
      'For every mutation plan, verdicts under the extended registry equal the mutated model for the target country, the control country is unchanged unless it is the target, default-registry verdicts called afterward are unchanged, the default and extended registries are deep-frozen against mutation, and removing validation from an unknown country returns the registry unchanged.',
    authority:
      'packages/effect-iban/src/registry.ts:4 extension returns a new registry without mutating the global; README.md:48 the bundled registry is immutable and extended explicitly.',
    limits: 'Mutations are built through the public withCountry, withBBANValidation, and withoutBBANValidation helpers against the bundled registry.',
  },
  histories: {
    arbitrary: fc.record({
      countryIndex: fc.nat({ max: 500 }),
      mutation: fc.nat({ max: 3 }),
      picks: fc.array(fc.nat({ max: 999 }), { maxLength: 48 }),
    }),
    states: ['mutation-national', 'mutation-replace'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      {
        name: 'be-always-false',
        enters: ['mutation-national'],
        build: (generated: RegistryHistory): RegistryHistory => ({ ...generated, countryIndex: beIndex, mutation: 0, picks: digits('539007547035') }),
      },
      {
        name: 'nl-chars-only',
        enters: ['mutation-replace'],
        build: (generated: RegistryHistory): RegistryHistory => ({
          ...generated,
          countryIndex: nlIndex,
          mutation: 3,
          picks: [0, 1, 2, 27, 0, 4, 1, 7, 1, 6, 4, 3, 0, 0],
        }),
      },
    ],
  },
  resolve: resolveRegistry,
  model: plan => ({
    control: stdEntries(modelIssues(plan.controlIban, true, mutatedViewFor(plan))),
    defaultControl: stdEntries(modelIssues(plan.controlIban, true)),
    defaultTarget: stdEntries(modelIssues(plan.targetIban, true)),
    frozenDefault: true,
    frozenMutated: true,
    target: stdEntries(modelIssues(plan.targetIban, true, mutatedViewFor(plan))),
    targetSetBlocked: false,
    unknownValidatorNone: true,
    withoutUnknownSame: true,
  }),
  reached: plan => [plan.mutation === 3 ? 'mutation-replace' : 'mutation-national'],
  driver: (plan, observe) => {
    try {
      const mutated = buildMutatedRegistry(plan);
      const targetDefinition = mutated.countries[plan.targetCode];
      observe('registry', {
        control: runObservedIssues(Option.some(plan.controlIban), { registry: mutated }),
        defaultControl: runObservedIssues(Option.some(plan.controlIban)),
        defaultTarget: runObservedIssues(Option.some(plan.targetIban)),
        frozenDefault:
          Object.isFrozen(Iban.defaultCountryRegistry) &&
          Object.isFrozen(Iban.defaultCountryRegistry.countries) &&
          Object.isFrozen(Iban.defaultCountryRegistry.countries[plan.targetCode]),
        frozenMutated: Object.isFrozen(mutated) && Object.isFrozen(mutated.countries) && Object.isFrozen(targetDefinition),
        target: runObservedIssues(Option.some(plan.targetIban), { registry: mutated }),
        // Evaluated last: on an unfrozen mutant this write succeeds and is observed; on the real
        // deep-frozen registry Reflect.set reports false and nothing changes.
        targetSetBlocked: targetDefinition === undefined ? null : Reflect.set(targetDefinition, 'chars', 999),
        unknownValidatorNone: Option.isNone(Iban.withBBANValidation(Iban.defaultCountryRegistry, 'ZZ', () => false)),
        withoutUnknownSame: Iban.withoutBBANValidation(Iban.defaultCountryRegistry, 'ZZ') === Iban.defaultCountryRegistry,
      });
    } catch {
      observe('registry', 'threw');
    }
  },
  check: (_plan, observations, expected) => differs('registry', 'registry-locality', observedValue(observations, 'registry'), expected) ?? pass,
  calibrations: [
    {
      name: 'mutation-leaks',
      law: 'registry-locality',
      history: { constructed: 'be-always-false' },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'registry'
            ? { ...observation, value: { control: [], defaultControl: [], defaultTarget: [], target: [] } }
            : observation
        ),
    },
  ],
  owns: ['src/iban.ts#validateIBAN', 'src/registry.ts#withCountry', 'src/registry.ts#withBBANValidation', 'src/registry.ts#withoutBBANValidation'],
});

oracleProperty({
  id: 'validation-no-defects',
  law: {
    statement:
      'For every generated optional input, validateIBAN, isValidIBAN, parseIBAN, extractIBAN, and isValidBBAN settle without throwing anything other than the typed InvalidIBAN parse failure.',
    authority:
      'packages/effect-iban/src/iban.ts:265 validation results are always values, never failures; iban.ts:434 parseIBAN fails with the tagged InvalidIBAN carrying the issue tree.',
    limits: 'Wrong values are the other validation laws; this law only separates typed failures from defects.',
  },
  histories: {
    arbitrary: validateArbitrary,
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      {
        name: 'mixed-validation',
        enters: [],
        build: (generated: ValidateHistory): ValidateHistory => ({
          ...generated,
          allowQr: false,
          countryIndex: chSpecIndex,
          inputMode: 0,
          picks: digits('31999123000889012'),
          tamper: 0,
        }),
      },
    ],
  },
  resolve: resolveValidate,
  model: () => null,
  driver: (plan, observe) => {
    const input = plan.input === undefined ? Option.none() : Option.some(plan.input);
    const options = { allowQRIBAN: plan.allowQr };
    let threw: string | null = null;
    const attempt = (name: string, call: () => unknown): void => {
      if (threw !== null) return;
      try {
        call();
      } catch (error) {
        if (!(name === 'parseIBAN' && isInvalidIbanError(error))) {
          threw = `${name}: ${error instanceof Error ? error.message : String(error)}`;
        }
      }
    };
    attempt('validateIBAN', () => Effect.runSync(Iban.validateIBAN(input, options)));
    attempt('isValidIBAN', () => Effect.runSync(Iban.isValidIBAN(input, options)));
    attempt('parseIBAN', () => Effect.runSync(Iban.parseIBAN(plan.input ?? '', options)));
    attempt('extractIBAN', () => Effect.runSync(Iban.extractIBAN(input, options)));
    attempt('isValidBBAN', () =>
      Effect.runSync(Iban.isValidBBAN(Option.some(plan.input?.slice(4) ?? ''), Option.some(plan.input?.slice(0, 2) ?? '')))
    );
    observe('threw', threw);
  },
  check: (_plan, observations, expected) => differs('threw', 'validation-no-defects', observedValue(observations, 'threw'), expected) ?? pass,
  calibrations: [
    {
      name: 'planted-defect',
      law: 'validation-no-defects',
      history: { constructed: 'mixed-validation' },
      corrupt: trace =>
        trace.map(observation => (observation.checkpoint === 'threw' ? { ...observation, value: 'validateIBAN: boom' } : observation)),
    },
  ],
  owns: ['src/iban.ts#validateIBAN', 'src/iban.ts#isValidIBAN', 'src/iban.ts#parseIBAN', 'src/iban.ts#extractIBAN', 'src/iban.ts#isValidBBAN'],
});

// Drift guard: the frozen snapshot above must equal the production registry, so a table
// change that does not refresh this file fails loudly instead of silently agreeing.
test('frozen snapshot matches the production registry', () => {
  for (const spec of SPEC) {
    const production = Iban.defaultCountryRegistry.countries[spec.code]!;
    expect(production.chars, spec.code).toBe(spec.chars);
    expect(production.bbanRegexp, spec.code).toBe(spec.regexp);
    expect(production.bbanValidation !== undefined, spec.code).toBe(spec.national !== null);
  }
  for (const [code, bank, branch, account] of RANGE_ROWS) {
    const production = Iban.defaultCountryRegistry.countries[code]!;
    expect(production.bankIdentifier ?? null, code).toBe(bank);
    expect(production.branchIdentifier ?? null, code).toBe(branch);
    expect(production.accountIdentifier ?? null, code).toBe(account);
  }
});
