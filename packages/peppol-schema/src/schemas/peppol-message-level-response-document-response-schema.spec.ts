// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolMessageLevelResponseDocumentResponse } from './peppol-message-level-response-document-response-schema.ts';

const lineResponse = {
  lineReference: { lineId: '/Catalogue/cac:CatalogueLine[3]' },
  response: { responseCode: 'RE', description: 'Validation gives error', status: { statusReasonCode: 'BV' } },
};

const validDocumentResponse = {
  response: { responseCode: 'RE', description: 'Rejected due to validation errors' },
  documentReference: { id: 'EnvelopeID-12456789', documentTypeCode: '9', versionId: '2' },
  lineResponse: [lineResponse],
};

describe('PeppolMessageLevelResponseDocumentResponse', () => {
  const testSchema = new TestSchema.Asserts(PeppolMessageLevelResponseDocumentResponse);
  const decode = testSchema.decoding();

  it('should decode a valid document response', () => decode.succeed(validDocumentResponse));

  it('should reject a document response without a response', () => {
    const { response: _response, ...noResponse } = validDocumentResponse;
    return decode.fail(noResponse, 'Missing key\n  at ["response"]');
  });

  it('should decode a document response without a line response array', () => {
    const { lineResponse: _lineResponse, ...noLineResponse } = validDocumentResponse;
    return decode.succeed(noLineResponse);
  });

  it('should decode a document response with no line responses', () => decode.succeed({ ...validDocumentResponse, lineResponse: [] }));

  it('should reject a document response with an invalid response code', () =>
    decode.fail({ ...validDocumentResponse, response: { responseCode: 'ZZ' } }, 'Expected "AB" | "AP" | "RE"\n  at ["response"]["responseCode"]'));

  it('should reject a line response without a line reference', () =>
    decode.fail(
      { ...validDocumentResponse, lineResponse: [{ response: lineResponse.response }] },
      'Missing key\n  at ["lineResponse"][0]["lineReference"]'
    ));
});
