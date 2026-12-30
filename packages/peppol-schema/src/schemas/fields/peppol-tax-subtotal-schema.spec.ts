// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolTaxSubTotal } from './peppol-tax-subtotal-schema.ts';

const validTaxSubtotal = {
  taxAmount: { currencyId: 'EUR', value: 20 },
  taxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } },
  taxableAmount: { currencyId: 'EUR', value: 100 },
};

describe('PeppolTaxSubtotal', () => {
  const testSchema = new TestSchema.Asserts(PeppolTaxSubTotal);
  const decode = testSchema.decoding();

  it('should parse a tax subtotal', () => decode.succeed(validTaxSubtotal));

  it('should reject a missing taxAmount', () =>
    decode.fail({ taxCategory: validTaxSubtotal.taxCategory, taxableAmount: validTaxSubtotal.taxableAmount }, 'Missing key\n  at ["taxAmount"]'));

  it('should reject a missing taxableAmount', () =>
    decode.fail({ taxAmount: validTaxSubtotal.taxAmount, taxCategory: { id: 'S', taxSchemeId: {} } }, 'Missing key\n  at ["taxableAmount"]'));

  it('should reject a missing taxCategory', () =>
    decode.fail({ taxAmount: validTaxSubtotal.taxAmount, taxableAmount: validTaxSubtotal.taxableAmount }, 'Missing key\n  at ["taxCategory"]'));
});
