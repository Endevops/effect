// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolBinaryObject } from './peppol-binary-object-schema.ts';

describe('PeppolBinaryObject', () => {
  const testSchema = new TestSchema.Asserts(PeppolBinaryObject);
  const decode = testSchema.decoding();

  it('should parse a binary object with standard base64 content', () =>
    decode.succeed({ content: 'aGVsbG8=', mimeCode: 'text/csv', filename: 'test.csv' }));

  it('should parse a binary object with base64url content', () =>
    decode.succeed({ content: 'aGVsbG8td29ybGQ_', mimeCode: 'application/pdf', filename: 'test.pdf' }));

  it('should reject a binary object without a mime code', () =>
    decode.fail({ content: 'aGVsbG8=', filename: 'test.csv' }, 'Missing key\n  at ["mimeCode"]'));

  it('should reject a binary object without a filename', () =>
    decode.fail({ content: 'aGVsbG8=', mimeCode: 'text/csv' }, 'Missing key\n  at ["filename"]'));

  it('should reject invalid base64 content', () =>
    decode.fail(
      { content: 'not base64!!', mimeCode: 'text/csv', filename: 'test.csv' },
      'Invalid base64\n  at ["content"]\nInvalid base64url\n  at ["content"]'
    ));
});
