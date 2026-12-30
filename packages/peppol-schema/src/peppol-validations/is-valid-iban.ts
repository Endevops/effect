import * as Array from 'effect/Array';
import * as Function from 'effect/Function';
import * as EffectNumber from 'effect/Number';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

import { normalizeSpace } from './normalize-space.ts';

/**
 * @description IBAN validation using mod 97 algorithm.
 *
 * @example
 *   ```ts
 *   isValidIBAN('GB82 WEST 1234 5698 7654 32'); // true
 *   ```;
 *
 * @param iban - The IBAN to validate, with or without spaces.
 *
 * @returns `true` when the normalised value matches the `{2 letters}{2 digits}{up to 30 alphanumerics}` shape and its mod 97 remainder is 1,
 *   otherwise `false`.
 */
export function isValidIBAN(iban: string): boolean {
  const s = String.replaceAll(/[ \t\r\n]/g, '')(normalizeSpace(iban));
  if (!/^[A-Z]{2}\d{2}[A-Za-z0-9]{0,30}$/.test(s)) return false;
  const rearranged = String.slice(4)(s) + String.slice(0, 4)(s);
  const converted = Function.pipe(
    String.split(rearranged, ''),
    Array.map(ch => {
      const code = Option.getOrElse(String.charCodeAt(ch, 0), () => Number.NaN);
      // A=10..Z=35, digits 0..9
      return EffectNumber.between(code, { maximum: 90, minimum: 65 }) ? `${code - 55}` : ch;
    }),
    Array.join('')
  );
  // mod 97 calculation on big integer string
  let remainder = 0;
  for (const c of converted) {
    remainder = (remainder * 10 + (Option.getOrElse(String.charCodeAt(c, 0), () => Number.NaN) - 48)) % 97;
  }
  return remainder === 1;
}
