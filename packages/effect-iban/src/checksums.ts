/**
 * @description The arithmetic behind IBAN and BBAN validation.
 *
 * The IBAN check digits are a MOD-97-10 checksum over the whole number. Several countries also put their own check digits inside the BBAN, each with
 * a different weighting, so those are implemented per country here.
 *
 * Every digit is parsed through {@link IntFromDigits}: a missing or non-digit character fails the check instead of silently becoming `NaN`, and the
 * arithmetic is folded over `Option` so a bad character short-circuits the whole check.
 */

import * as Arr from 'effect/Array';
import * as Num from 'effect/Number';
import * as Option from 'effect/Option';
import * as Schema from 'effect/Schema';
import * as Str from 'effect/String';

import { IntFromDigits } from './parsing.ts';

const decodeInt = /*@__PURE__*/ Schema.decodeOption(IntFromDigits);

const digitAt = (value: string, index: number): Option.Option<number> => decodeInt(Str.slice(index, index + 1)(value));

/**
 * @description The package-wide normalization: strip spaces, dashes and dots, then uppercase.
 */
const normalize = (value: string): string => Str.toUpperCase(Str.replaceAll(/[\s.-]+/g, '')(value));

const weightedSum = (value: string, weights: ReadonlyArray<number>): Option.Option<number> =>
  Option.all(
    Arr.map(Arr.zip(Str.split('')(value), weights), ([character, weight]) => Option.map(digitAt(character, 0), digit => digit * weight))
  ).pipe(Option.map(products => Num.sumAll(products)));

/**
 * @description Turn letters into their IBAN numeric value (`A`/`a` = 10, ..., `Z`/`z` = 35), leaving digits and other characters as they are.
 */
export const replaceCharacterWithCode = (value: string): string =>
  Arr.join('')(
    Arr.map(Str.split('')(value), character =>
      Str.charCodeAt(0)(character).pipe(
        Option.filter(code => Num.between({ minimum: 65, maximum: 90 })(code) || Num.between({ minimum: 97, maximum: 122 })(code)),
        Option.map(code => (code >= 97 ? code - 87 : code - 55).toString()),
        Option.getOrElse(() => character)
      )
    )
  );

/**
 * @description MOD-97-10 over a numeric string, processing six digits at a time so the whole value never has to fit in a JavaScript number.
 *
 * Returns `Option.none()` when a chunk is not numeric, the case the original implementation expressed as `NaN`.
 */
export const mod9710 = (validationString: string): Option.Option<number> =>
  Str.length(validationString) > 2
    ? Option.flatMap(decodeInt(Str.slice(0, 6)(validationString)), part => mod9710(`${part % 97}${Str.slice(6)(validationString)}`))
    : Option.map(decodeInt(validationString), value => value % 97);

/**
 * @description MOD-97-10 of an IBAN with its country code and check digits moved to the end. Separators and case are normalized first.
 */
export const mod9710Iban = (iban: string): Option.Option<number> => {
  const electronic = normalize(iban);
  return mod9710(replaceCharacterWithCode(Str.slice(4)(electronic) + Str.slice(0, 4)(electronic)));
};

/**
 * @description Whether an IBAN's two check digits match its content. Separators and case are normalized first.
 */
export const isValidIBANChecksum = (iban: string): boolean => {
  const electronic = normalize(iban);
  return Option.all([
    decodeInt(Str.slice(2, 4)(electronic)),
    mod9710(replaceCharacterWithCode(`${Str.slice(4)(electronic)}${Str.slice(0, 2)(electronic)}00`)),
  ]).pipe(Option.exists(([providedChecksum, rest]) => 98 - rest === providedChecksum));
};

/**
 * @description Norway: MOD-11 over the first ten digits of the BBAN.
 */
export const checkNorwayBBAN = (bban: string): boolean => {
  const stripped = normalize(bban);
  return Option.all([weightedSum(stripped, [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]), digitAt(stripped, 10)]).pipe(
    Option.exists(([sum, controlDigit]) => {
      const remainder = sum % 11;
      return controlDigit === (remainder === 0 ? 0 : 11 - remainder);
    })
  );
};

/**
 * @description Belgium: the last two digits are the first part modulo 97 (0 becomes 97).
 */
export const checkBelgianBBAN = (bban: string): boolean => {
  const stripped = normalize(bban);
  const split = Str.length(stripped) - 2;
  return Option.all([decodeInt(Str.slice(0, split)(stripped)), decodeInt(Str.slice(split)(stripped))]).pipe(
    Option.exists(([checkingPart, checksum]) => {
      const remainder = checkingPart % 97 === 0 ? 97 : checkingPart % 97;
      return remainder === checksum;
    })
  );
};

/**
 * @description BA, ME, MK, PT, RS, SI: the BBAN itself must be 1 modulo 97.
 */
export const checkMod9710BBAN = (bban: string): boolean => mod9710(normalize(bban)).pipe(Option.exists(remainder => remainder === 1));

/**
 * @description Poland: weighted MOD-10 over the first seven digits.
 */
export const checkPolandBBAN = (bban: string): boolean => {
  const electronic = normalize(bban);
  return Option.all([weightedSum(electronic, [3, 9, 7, 1, 3, 9, 7]), digitAt(electronic, 7)]).pipe(
    Option.exists(([sum, controlDigit]) => {
      const remainder = sum % 10;
      return controlDigit === (remainder === 0 ? 0 : 10 - remainder);
    })
  );
};

/**
 * @description Spain: separate MOD-11 checks for the bank/branch and the account number.
 */
export const checkSpainBBAN = (bban: string): boolean => {
  const electronic = normalize(bban);
  return Option.all([
    weightedSum(Str.slice(0, 8)(electronic), [4, 8, 5, 10, 9, 7, 3, 6]),
    weightedSum(Str.slice(10, 20)(electronic), [1, 2, 4, 8, 5, 10, 9, 7, 3, 6]),
    digitAt(electronic, 8),
    digitAt(electronic, 9),
  ]).pipe(
    Option.exists(([bankBranchSum, accountSum, controlBankBranch, controlAccount]) => {
      const bankBranchRemainder = bankBranchSum % 11;
      if (controlBankBranch !== (bankBranchRemainder === 0 ? 0 : bankBranchRemainder === 1 ? 1 : 11 - bankBranchRemainder)) return false;
      const accountRemainder = accountSum % 11;
      return controlAccount === (accountRemainder === 0 ? 0 : accountRemainder === 1 ? 1 : 11 - accountRemainder);
    })
  );
};

/**
 * @description The MOD-11-10 check used inside Croatian account numbers.
 */
const checkMod1110 = (toCheck: string, control: number): boolean =>
  Arr.reduce(Str.split('')(toCheck), Option.some(10), (nr, character) =>
    Option.flatMap(nr, value =>
      Option.map(digitAt(character, 0), digit => {
        const next = value + digit;
        const normalized = next % 10 === 0 ? next : next % 10;
        return (normalized * 2) % 11;
      })
    )
  ).pipe(Option.exists(nr => control === (11 - nr === 10 ? 0 : 11 - nr)));

/**
 * @description Croatia: MOD-11-10 over bank/branch and over the account number.
 */
export const checkCroatianBBAN = (bban: string): boolean => {
  const electronic = normalize(bban);
  return Option.all([digitAt(electronic, 6), digitAt(electronic, 16)]).pipe(
    Option.exists(
      ([controlBankBranch, controlAccount]) =>
        checkMod1110(Str.slice(0, 6)(electronic), controlBankBranch) && checkMod1110(Str.slice(7, 16)(electronic), controlAccount)
    )
  );
};

/**
 * @description Czechia and Slovakia: MOD-11 over the account prefix and the account suffix.
 */
export const checkCzechAndSlovakBBAN = (bban: string): boolean => {
  const electronic = normalize(bban);
  return Option.all([
    weightedSum(Str.slice(4, 9)(electronic), [10, 5, 8, 4, 2, 1]),
    weightedSum(Str.slice(10, 19)(electronic), [6, 3, 7, 9, 10, 5, 8, 4, 2, 1]),
    digitAt(electronic, 9),
    digitAt(electronic, 19),
  ]).pipe(
    Option.exists(([prefixSum, suffixSum, controlPrefix, controlSuffix]) => {
      const prefixRemainder = prefixSum % 11;
      if (controlPrefix !== (prefixRemainder === 0 ? 0 : prefixRemainder === 1 ? 1 : 11 - prefixRemainder)) return false;
      const suffixRemainder = suffixSum % 11;
      return controlSuffix === (suffixRemainder === 0 ? 0 : suffixRemainder === 1 ? 1 : 11 - suffixRemainder);
    })
  );
};

/**
 * @description Estonia: weighted MOD-10 over the account digits.
 */
export const checkEstonianBBAN = (bban: string): boolean => {
  const electronic = normalize(bban);
  return Option.all([weightedSum(Str.slice(2, 15)(electronic), [7, 1, 3, 7, 1, 3, 7, 1, 3, 7, 1, 3, 7]), digitAt(electronic, 15)]).pipe(
    Option.exists(([sum, controlDigit]) => {
      const remainder = sum % 10;
      return controlDigit === (remainder === 0 ? 0 : 10 - remainder);
    })
  );
};

/**
 * @description French RIB letter values (`A`/`J` = 1, `B`/`K`/`S` = 2, ...). Used by France and Monaco.
 */
const FRENCH_LETTER_VALUES: Readonly<Record<string, string>> = {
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

/**
 * @description Italy and San Marino: the first BBAN character is the CIN check letter over the remaining 22 characters. Odd positions (counting from
 * `1`) use a substitution table, even positions use digit or letter values, and the sum modulo 26 selects the CIN letter.
 */
const CIN_ODD_DIGITS: ReadonlyArray<number> = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21];
const CIN_ODD_LETTERS: ReadonlyArray<number> = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 22, 25, 24, 23, 23];

const cinCharacterValue = (character: string, oddPosition: boolean): Option.Option<number> =>
  Str.charCodeAt(0)(character).pipe(
    Option.flatMap(code => {
      if (Num.between({ minimum: 48, maximum: 57 })(code)) return oddPosition ? Arr.get(CIN_ODD_DIGITS, code - 48) : Option.some(code - 48);
      if (Num.between({ minimum: 65, maximum: 90 })(code)) return oddPosition ? Arr.get(CIN_ODD_LETTERS, code - 65) : Option.some(code - 65);
      return Option.none();
    })
  );

/**
 * @description Italy and San Marino CIN: the leading letter must equal the check letter computed over the rest of the BBAN.
 */
export const checkItalianCINBBAN = (bban: string): boolean => {
  const electronic = normalize(bban);
  const rest = Str.slice(1)(electronic);
  return Option.all([
    cinCharacterValue(Str.slice(0, 1)(electronic), false),
    Arr.reduce(
      Arr.map(Str.split('')(rest), (character, index) => [character, index] as const),
      Option.some(0),
      (total, [character, index]) => Option.flatMap(total, sum => Option.map(cinCharacterValue(character, index % 2 === 0), value => sum + value))
    ),
  ]).pipe(Option.exists(([cinValue, sum]) => Str.length(electronic) === 23 && /^[A-Z]$/.test(Str.slice(0, 1)(electronic)) && cinValue === sum % 26));
};

/**
 * @description France, Monaco and the French territories sharing their BBAN format: letters in the RIB are converted to their bank digits and the
 * result must be 0 modulo 97.
 */
export const checkFrenchBBAN = (bban: string): boolean =>
  Option.exists(
    mod9710(Arr.join('')(Arr.map(Str.split('')(normalize(bban)), character => FRENCH_LETTER_VALUES[character] ?? character))),
    remainder => remainder === 0
  );

/**
 * @description Hungary: weighted MOD-10 over the bank/branch and over the account number.
 */
export const checkHungarianBBAN = (bban: string): boolean => {
  const electronic = normalize(bban);
  const weights = [9, 7, 3, 1, 9, 7, 3, 1, 9, 7, 3, 1, 9, 7, 3];
  const shortAccount = Str.endsWith('00000000')(electronic);
  return Option.all([
    weightedSum(Str.slice(0, 7)(electronic), weights),
    weightedSum(shortAccount ? Str.slice(8, 15)(electronic) : Str.slice(8, 23)(electronic), weights),
    digitAt(electronic, 7),
    digitAt(electronic, shortAccount ? 15 : 23),
  ]).pipe(
    Option.exists(([bankBranchSum, accountSum, controlBankBranch, controlAccount]) => {
      const bankBranchRemainder = bankBranchSum % 10;
      if (controlBankBranch !== (bankBranchRemainder === 0 ? 0 : 10 - bankBranchRemainder)) return false;
      const accountRemainder = accountSum % 10;
      return controlAccount === (accountRemainder === 0 ? 0 : 10 - accountRemainder);
    })
  );
};
