import * as Array from 'effect/Array';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

/**
 * @description [GLN](https://en.wikipedia.org/wiki/Global_Location_Number) check (GS1)
 *
 * @example
 *   ```ts
 *   isValidGLN('1234567890128'); // { success: true }
 *   ```;
 *
 * @param val - The GLN to validate. Whitespace is stripped first.
 *
 * @returns `{ success: true }` when the computed check digit matches the last digit, otherwise `{ success: false, expected, actual }` with the
 *   computed and supplied check digits.
 */
export function isValidGLN(val: string): { success: true } | { success: false; expected: number; actual: number } {
  const value = String.replaceAll(/\s+/g, '')(val ?? '');
  const len = value.length - 1;

  const body = String.slice(0, len)(value);
  // `String.split('')` yields `['']` for an empty string where native `split('')` yields `[]`
  const chars = String.isEmpty(body) ? [] : String.split(body, '');
  const digits = Array.reverse(Array.map(chars, c => Option.getOrElse(String.charCodeAt(c, 0), () => Number.NaN) - 48));

  const weightedSum = Array.reduce(digits, 0, (sum, d, i) => sum + d * (1 + ((i + 1) % 2) * 2));
  const check = (10 - (weightedSum % 10)) % 10;
  const success = check === Number(value[len]);
  if (success) {
    return { success: true };
  }
  return { actual: Number(value[len]), expected: check, success: false };
}
