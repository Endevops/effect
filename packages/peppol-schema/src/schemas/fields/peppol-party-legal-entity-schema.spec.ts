// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolPartyLegalEntity } from './peppol-party-legal-entity-schema.ts';

describe('PeppolPartyLegalEntity', () => {
  const testSchema = new TestSchema.Asserts(PeppolPartyLegalEntity);
  const decode = testSchema.decoding();

  it('should parse with only a registrationName', () => decode.succeed({ registrationName: 'Seller Ltd' }));

  it('should parse with optional companyId and companyLegalForm', () =>
    decode.succeed({ registrationName: 'Seller Ltd', companyId: { id: '987654321', schemeId: '0088' }, companyLegalForm: 'Share capital' }));

  it('should reject a missing registrationName', () => decode.fail({}, 'Missing key\n  at ["registrationName"]'));

  it('should reject a companyId without an id', () =>
    decode.fail({ registrationName: 'Seller Ltd', companyId: {} }, 'Missing key\n  at ["companyId"]["id"]'));
});
