// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolCreditNoteLine } from './peppol-credit-note-line-schema.ts';

const validCreditNoteLine = {
  creditedQuantity: { unitCode: 'C62', value: 2 },
  id: '1',
  item: { classifiedTaxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } }, name: 'Widget' },
  lineExtensionAmount: { currencyId: 'EUR', value: 100 },
  price: { priceAmount: { currencyId: 'EUR', value: 50 } },
};

describe('PeppolCreditNoteLine', () => {
  const testSchema = new TestSchema.Asserts(PeppolCreditNoteLine);
  const decode = testSchema.decoding();

  it('should parse a credit note line', () => decode.succeed(validCreditNoteLine));

  it('should reject a credit note line without a credited quantity', () => {
    const { creditedQuantity: _qty, ...noQty } = validCreditNoteLine;
    return decode.fail(noQty, 'Missing key\n  at ["creditedQuantity"]');
  });

  it('should reject a credited quantity without a unit code', () =>
    decode.fail({ ...validCreditNoteLine, creditedQuantity: { value: 2 } }, 'Missing key\n  at ["creditedQuantity"]["unitCode"]'));

  it('should reject a credited quantity without a value', () =>
    decode.fail({ ...validCreditNoteLine, creditedQuantity: { unitCode: 'C62' } }, 'Missing key\n  at ["creditedQuantity"]["value"]'));
});
