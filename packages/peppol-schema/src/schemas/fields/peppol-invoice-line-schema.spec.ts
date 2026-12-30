// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolInvoiceLine } from './peppol-invoice-line-schema.ts';

const validInvoiceLine = {
  id: '1',
  invoicedQuantity: { unitCode: 'C62', value: 100 },
  item: { classifiedTaxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } }, name: 'Widget' },
  lineExtensionAmount: { currencyId: 'EUR', value: 3800 },
  price: { priceAmount: { currencyId: 'EUR', value: 38 } },
};

describe('PeppolInvoiceLine', () => {
  const testSchema = new TestSchema.Asserts(PeppolInvoiceLine);
  const decode = testSchema.decoding();

  it('should parse an invoice line', () => decode.succeed(validInvoiceLine));

  it('should reject an invoice line without an invoiced quantity', () => {
    const { invoicedQuantity: _qty, ...noQty } = validInvoiceLine;
    return decode.fail(noQty, 'Missing key\n  at ["invoicedQuantity"]');
  });

  it('should reject an invoiced quantity without a unit code', () =>
    decode.fail({ ...validInvoiceLine, invoicedQuantity: { value: 100 } }, 'Missing key\n  at ["invoicedQuantity"]["unitCode"]'));

  it('should reject an invoiced quantity without a value', () =>
    decode.fail({ ...validInvoiceLine, invoicedQuantity: { unitCode: 'C62' } }, 'Missing key\n  at ["invoicedQuantity"]["value"]'));
});
