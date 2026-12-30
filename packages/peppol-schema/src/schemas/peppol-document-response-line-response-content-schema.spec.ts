// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolDocumentResponseLineResponseContent } from './peppol-document-response-line-response-content-schema.ts';

const validContent = { responseCode: 'RE', description: 'Validation gives error [CL-T77-R0002]', status: { statusReasonCode: 'BV' } };

describe('PeppolDocumentResponseLineResponseContent', () => {
  const testSchema = new TestSchema.Asserts(PeppolDocumentResponseLineResponseContent);
  const decode = testSchema.decoding();

  it('should decode valid line response content', () => decode.succeed(validContent));

  it('should reject line response content without a description', () => {
    const { description: _description, ...noDescription } = validContent;
    return decode.fail(noDescription, 'Missing key\n  at ["description"]');
  });

  it('should reject line response content without a status', () => {
    const { status: _status, ...noStatus } = validContent;
    return decode.fail(noStatus, 'Missing key\n  at ["status"]');
  });

  it('should reject line response content with an invalid status reason code', () =>
    decode.fail({ ...validContent, status: { statusReasonCode: 'ZZ' } }, 'Expected "BV" | "BW" | "SV"\n  at ["status"]["statusReasonCode"]'));
});
