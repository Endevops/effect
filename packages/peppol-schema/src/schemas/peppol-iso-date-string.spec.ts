import * as DateTime from 'effect/DateTime';
// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolIsoDateString } from './peppol-iso-date-string.ts';

describe('peppolIsoDateStringSchema', () => {
  const testSchema = new TestSchema.Asserts(PeppolIsoDateString);
  const decode = testSchema.decoding();

  it('should decode a valid ISO date string', () => decode.succeed('2024-01-15', DateTime.makeUnsafe('2024-01-15T00:00:00Z') as PeppolIsoDateString));

  it('should decode a valid ISO date string with timezone', () =>
    decode.succeed('2024-01-15Z', DateTime.makeUnsafe('2024-01-15T00:00:00Z') as PeppolIsoDateString));

  it('should reject a non-padded date', () => decode.fail('2024-1-5', 'Expected a string matching the RegExp ^\\d{4}-\\d{2}-\\d{2}Z?$'));

  it('should reject a partial date', () => decode.fail('2024-01', 'Expected a string matching the RegExp ^\\d{4}-\\d{2}-\\d{2}Z?$'));

  it('should reject a non-string date', () => decode.fail(20_240_115, 'Expected string'));
});
