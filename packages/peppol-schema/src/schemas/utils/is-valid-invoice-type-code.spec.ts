import { describe, expect, it } from 'vite-plus/test';

import { isValidInvoiceTypeCode } from '#/schemas/utils/is-valid-invoice-type-code.ts';
import { invoiceTypeCodesKeys } from '#/values/invoice-type-codes.generated.ts';

describe('isValidInvoiceTypeCode', () => {
  it.each(invoiceTypeCodesKeys)('returns true for a valid invoice type code (%s)', code => {
    expect(isValidInvoiceTypeCode(code)).toBe(true);
  });

  it('returns false for an unknown code', () => {
    expect(isValidInvoiceTypeCode('999')).toBe(false);
  });
});
