import { Result } from 'effect';

/**
 * @description Base year added to two-digit CODA years. The standard does not define the century, so this is an application choice.
 */
export const DEFAULT_YEAR_BASE = 2000;

/**
 * @description Shared fixed-width field helpers for the record parser and the structured-communication decoder.
 */

/**
 * @description Slices a 1-based, inclusive field range out of a fixed-width CODA payload.
 */
export const at = (line: string, start: number, end: number = start): string => line.slice(start - 1, end);

/**
 * @description Same as {@link at}, with surrounding blanks removed.
 */
export const text = (line: string, start: number, end: number = start): string => at(line, start, end).trim();

export type CodaDateResult = Result.Result<string, 'format' | 'calendar'>;

/**
 * @description Parses a DDMMYY field, expanding the century with `yearBase`.
 */
export const parseCodaDate = (value: string, yearBase: number): CodaDateResult => {
  if (!/^\d{6}$/.test(value)) return Result.fail('format');

  const day = Number(value.slice(0, 2));
  const month = Number(value.slice(2, 4));
  const year = yearBase + Number(value.slice(4, 6));
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    return Result.fail('calendar');
  }

  return Result.succeed(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
};
