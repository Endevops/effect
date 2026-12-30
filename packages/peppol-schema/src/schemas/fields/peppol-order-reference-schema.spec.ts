// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolOrderReference } from './peppol-order-reference-schema.ts';

describe('PeppolOrderReference', () => {
  const testSchema = new TestSchema.Asserts(PeppolOrderReference);
  const decode = testSchema.decoding();

  it('should parse a purchase order reference', () => decode.succeed({ id: '98776' }));

  it('should parse with an optional salesOrderId', () => decode.succeed({ id: '98776', salesOrderId: '112233' }));

  it('should reject a missing id', () => decode.fail({ salesOrderId: '112233' }, 'Missing key\n  at ["id"]'));
});
