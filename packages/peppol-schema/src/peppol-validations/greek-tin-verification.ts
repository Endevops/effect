import * as Array from 'effect/Array';
import * as String from 'effect/String';

/**
 * @description Greek TIN verification.
 *
 * @example
 *   ```ts
 *   greekTinVerification('123456783'); // true
 *   ```;
 *
 * @param val - The nine digit Greek tax identification number.
 *
 * @returns `true` when the value is nine digits and the computed checksum matches the last digit, otherwise `false`.
 */
export function greekTinVerification(val: string): boolean {
  if (!/^\d{9}$/.test(val)) return false;
  const digits = Array.map(String.split(val, ''), Number);
  const weights = [256, 128, 64, 32, 16, 8, 4, 2];
  const checksum = Array.reduce(weights, 0, (sum, weight, index) => sum + (digits[index] ?? 0) * weight);

  return (checksum % 11) % 10 === Number(String.slice(8, 9)(val));
}
