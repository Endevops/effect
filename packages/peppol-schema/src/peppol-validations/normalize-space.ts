import * as String from 'effect/String';

/**
 * @description Normalize whitespace in a string by replacing multiple whitespace characters with a single space and trimming.
 */
export function normalizeSpace(input: string): string {
  const s = typeof input === 'string' ? input : input == null ? '' : globalThis.String(input);
  return String.trim(String.replaceAll(/\s+/g, ' ')(s));
}
