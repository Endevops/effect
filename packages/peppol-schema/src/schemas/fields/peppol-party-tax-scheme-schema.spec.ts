// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolPartyTaxScheme } from './peppol-party-tax-scheme-schema.ts';

describe('PeppolPartyTaxScheme', () => {
  const testSchema = new TestSchema.Asserts(PeppolPartyTaxScheme);
  const decode = testSchema.decoding();

  it('should parse a party tax scheme', () => decode.succeed({ companyId: 'GB123456789', taxSchemeId: { id: 'VAT' } }));

  it('should default the tax scheme id to VAT', () =>
    decode.succeed({ companyId: 'GB123456789', taxSchemeId: {} }, { companyId: 'GB123456789', taxSchemeId: { id: 'VAT' } } as PeppolPartyTaxScheme));

  it('should reject a missing companyId', () => decode.fail({ taxSchemeId: {} }, 'Missing key\n  at ["companyId"]'));

  it('should reject a missing taxSchemeId', () => decode.fail({ companyId: 'GB123456789' }, 'Missing key\n  at ["taxSchemeId"]'));
});
