// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolPaymentTerms } from './peppol-payment-terms-schema.ts';

describe('PeppolPaymentTerms', () => {
  const testSchema = new TestSchema.Asserts(PeppolPaymentTerms);
  const decode = testSchema.decoding();

  it('should parse payment terms', () => decode.succeed({ note: 'Net within 30 days' }));

  it('should reject missing payment terms', () => decode.fail({}, 'Missing key\n  at ["note"]'));
});
