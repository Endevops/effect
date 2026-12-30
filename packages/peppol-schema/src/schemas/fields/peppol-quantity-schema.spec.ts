// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolQuantity } from './peppol-quantity-schema.ts';

describe('PeppolQuantity', () => {
  const testSchema = new TestSchema.Asserts(PeppolQuantity);
  const decode = testSchema.decoding();

  it('should parse a quantity with a unit code', () => decode.succeed({ value: 2, unitCode: 'C62' }));

  it('should parse a quantity without a unit code', () => decode.succeed({ value: 2 }));

  it('should reject a missing value', () => decode.fail({ unitCode: 'C62' }, 'Missing key\n  at ["value"]'));

  it('should reject a non-numeric value', () => decode.fail({ value: 'x' }, 'Expected number\n  at ["value"]'));
});
