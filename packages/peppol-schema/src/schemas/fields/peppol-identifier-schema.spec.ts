// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolIdentifier } from './peppol-identifier-schema.ts';

describe('identifierSchema', () => {
  const testSchema = new TestSchema.Asserts(PeppolIdentifier);
  const decode = testSchema.decoding();

  it('should parse an identifier with a scheme', () => decode.succeed({ id: '1234567890', schemeId: '0088' }));

  it('should parse an identifier without a scheme', () => decode.succeed({ id: '1234567890' }));

  it('should reject an identifier without an id', () => decode.fail({ schemeId: '0088' }, 'Missing key\n  at ["id"]'));

  it('should reject a non-string id', () => decode.fail({ id: 42 }, 'Expected string\n  at ["id"]'));
});
