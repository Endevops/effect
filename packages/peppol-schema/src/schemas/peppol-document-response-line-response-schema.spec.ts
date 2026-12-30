import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import { PeppolDocumentResponseLineResponse } from './peppol-document-response-line-response-schema.ts';

const response = { responseCode: 'RE', description: 'Validation gives error', status: { statusReasonCode: 'BV' } };

const validLineResponse = { lineReference: { lineId: '/Catalogue/cac:CatalogueLine[3]' }, response };

describe('PeppolDocumentResponseLineResponse', () => {
  const testSchema = new TestSchema.Asserts(PeppolDocumentResponseLineResponse);
  const decode = testSchema.decoding();

  it('should decode a valid line response', () => decode.succeed(validLineResponse));

  it('should reject a line response without a line reference', () => decode.fail({ response }, 'Missing key\n  at ["lineReference"]'));

  it('should reject a line response without a response', () =>
    decode.fail({ lineReference: validLineResponse.lineReference }, 'Missing key\n  at ["response"]'));

  it('should reject a line reference without a line id', () =>
    decode.fail({ lineReference: {}, response }, 'Missing key\n  at ["lineReference"]["lineId"]'));
});
