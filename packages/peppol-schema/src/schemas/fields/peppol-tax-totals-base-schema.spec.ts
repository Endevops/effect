// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolTaxTotal } from './peppol-tax-totals-base-schema.ts';

describe('PeppolTaxTotalsBase', () => {
  const testSchema = new TestSchema.Asserts(PeppolTaxTotal);
  const decode = testSchema.decoding();

  it('should parse a tax total without subtotals', () => decode.succeed({ taxAmount: { currencyId: 'EUR', value: 20 } }));

  it('should parse a tax total with subtotals', () =>
    decode.succeed({
      taxAmount: { currencyId: 'EUR', value: 20 },
      taxSubtotals: [
        {
          taxAmount: { currencyId: 'EUR', value: 20 },
          taxCategory: { id: 'S', taxSchemeId: { id: 'VAT' } },
          taxableAmount: { currencyId: 'EUR', value: 100 },
        },
      ],
    }));

  it('should reject a missing taxAmount', () => decode.fail({}, 'Missing key\n  at ["taxAmount"]'));
});
