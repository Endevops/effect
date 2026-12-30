// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolItemClassification } from './peppol-item-classification-schema.ts';

describe('PeppolItemClassification', () => {
  const testSchema = new TestSchema.Asserts(PeppolItemClassification);
  const decode = testSchema.decoding();

  it('should parse an item classification', () => decode.succeed({ id: '9873242', listId: 'AA' }));

  it('should parse an item classification with a list version id', () => decode.succeed({ id: '9873242', listId: 'AA', listVersionId: '1' }));

  it('should reject an item classification without an id', () => decode.fail({ listId: 'AA' }, 'Missing key\n  at ["id"]'));

  it('should reject an item classification without a list id', () => decode.fail({ id: '9873242' }, 'Missing key\n  at ["listId"]'));
});
