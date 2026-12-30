import { describe, expect, it } from 'vite-plus/test';

import { invoiceTypeCodesKeys } from '#/values/invoice-type-codes.generated.ts';

import { getInvoiceTypeCodeDescription } from './get-invoice-type-code-description.ts';

describe('getInvoiceTypeCodeDescription', () => {
  it.each(invoiceTypeCodesKeys)('returns the description for a valid invoice type code (%s)', code => {
    expect(getInvoiceTypeCodeDescription(code as never)).toBeTruthy();
  });
});
