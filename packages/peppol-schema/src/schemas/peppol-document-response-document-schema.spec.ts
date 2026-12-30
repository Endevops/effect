// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolDocumentResponseDocument } from './peppol-document-response-document-schema.ts';

describe('PeppolDocumentResponseDocument', () => {
  const testSchema = new TestSchema.Asserts(PeppolDocumentResponseDocument);
  const decode = testSchema.decoding();

  it('should decode a document response with only a response code', () => decode.succeed({ responseCode: 'RE' }));

  it('should decode a document response with a description', () =>
    decode.succeed({ responseCode: 'RE', description: 'Rejected due to validation errors' }));

  it('should reject a document response without a response code', () =>
    decode.fail({ description: 'Rejected' }, 'Missing key\n  at ["responseCode"]'));

  it('should reject a document response with an invalid response code', () =>
    decode.fail({ responseCode: 'ZZ' }, 'Expected "AB" | "AP" | "RE"\n  at ["responseCode"]'));
});
