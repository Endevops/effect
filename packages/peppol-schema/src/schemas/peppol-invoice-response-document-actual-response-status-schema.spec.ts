// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolInvoiceResponseDocumentActualResponseStatus } from './peppol-invoice-response-document-actual-response-status-schema.ts';

describe('PeppolInvoiceResponseDocumentActualResponseStatus', () => {
  const testSchema = new TestSchema.Asserts(PeppolInvoiceResponseDocumentActualResponseStatus);
  const decode = testSchema.decoding();

  it('should decode an empty status', () => decode.succeed({}));

  it('should decode a fully populated status', () =>
    decode.succeed({
      statusReasonCode: { value: 'NOA', listId: 'OPStatusAction' },
      statusReason: 'VAT Reference not found',
      condition: [{ attributeId: 'BT-48', description: 'EU123456789' }],
    }));

  it('should decode a status with a condition without a description', () => decode.succeed({ condition: [{ attributeId: 'BT-48' }] }));

  it('should reject a condition without a required attribute id', () =>
    decode.fail({ condition: [{}] }, 'Missing key\n  at ["condition"][0]["attributeId"]'));
});
