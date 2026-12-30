// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { peppolReferenceSchema } from './peppol-reference-schema.ts';

describe('peppolReferenceSchema', () => {
  const testSchema = new TestSchema.Asserts(peppolReferenceSchema);
  const decode = testSchema.decoding();

  it('should parse a reference struct', () => decode.succeed({ id: 'PO-001' }));

  it('should parse undefined', () => decode.succeed(undefined));

  it('should reject an object without an id', () => decode.fail({ foo: 'bar' }, 'Missing key\n  at ["id"]'));

  it('should reject a non-string id', () => decode.fail({ id: 123 }, 'Expected string\n  at ["id"]'));

  it('should reject null', () => decode.fail(null, 'Expected object | undefined'));
});
