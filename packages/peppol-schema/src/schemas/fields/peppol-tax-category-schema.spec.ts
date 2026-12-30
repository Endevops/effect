// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import { describe, it } from 'vite-plus/test';

import { decoding } from '#/test/schema-asserts.ts';

import { PeppolTaxCategory } from './peppol-tax-category-schema.ts';

describe('PeppolTaxCategory', () => {
  const decode = decoding(PeppolTaxCategory);

  it('should parse a tax category', () => decode.succeed({ id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } }));

  it('should default the tax scheme id to VAT', () => decode.succeed({ id: 'S', taxSchemeId: {} }, { id: 'S', taxSchemeId: { id: 'VAT' } }));

  it('should reject a missing id', () => decode.fail({ taxSchemeId: {} }, 'Missing key\n  at ["id"]'));

  it('should reject an invalid tax category id', () =>
    decode.fail({ id: 'XX', taxSchemeId: {} }, 'Expected "AE" | "E" | "S" | "Z" | "G" | "O" | "K" | "L" | "M" | "B"\n  at ["id"]'));

  it('should reject a missing taxSchemeId', () => decode.fail({ id: 'S' }, 'Missing key\n  at ["taxSchemeId"]'));
});
