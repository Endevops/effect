// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import { describe, it } from 'vite-plus/test';

import { decoding } from '#/test/schema-asserts.ts';

import { PeppolTaxSubTotalCategory } from './peppol-tax-subtotal-category-schema.ts';

describe('PeppolTaxSubtotalCategory', () => {
  const decode = decoding(PeppolTaxSubTotalCategory);

  it('should parse with a tax exemption reason', () =>
    decode.succeed({ id: 'E', taxSchemeId: { id: 'VAT' }, taxExemptionReason: 'Exempt', taxExemptionReasonCode: 'VATEX-EU-132' }));

  it('should default the tax scheme id to VAT without exemption fields', () =>
    decode.succeed({ id: 'S', taxSchemeId: {} }, { id: 'S', taxSchemeId: { id: 'VAT' } }));

  it('should reject a missing id', () => decode.fail({ taxSchemeId: {} }, 'Missing key\n  at ["id"]'));

  it('should reject an invalid tax category id', () =>
    decode.fail({ id: 'XX', taxSchemeId: {} }, 'Expected "AE" | "B" | "E" | "G" | "K" | "L" | "M" | "O" | "S" | "Z"\n  at ["id"]'));
});
