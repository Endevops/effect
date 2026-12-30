// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolAmount } from './peppol-amount-schema.ts';

describe('PeppolAmount', () => {
  const testSchema = new TestSchema.Asserts(PeppolAmount);
  const decode = testSchema.decoding();

  it('should parse a monetary amount', () => decode.succeed({ currencyId: 'EUR', value: 100.5 }));

  it('should reject an amount without a value', () => decode.fail({ currencyId: 'EUR' }, 'Missing key\n  at ["value"]'));

  it('should reject an amount without a currency id', () => decode.fail({ value: 100 }, 'Missing key\n  at ["currencyId"]'));

  it('should reject a non-numeric value', () => decode.fail({ currencyId: 'EUR', value: '100' }, 'Expected number\n  at ["value"]'));
});
