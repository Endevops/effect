// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolMessageLevelResponseParty } from './peppol-message-level-response-party-schema.ts';

describe('PeppolMessageLevelResponseParty', () => {
  const testSchema = new TestSchema.Asserts(PeppolMessageLevelResponseParty);
  const decode = testSchema.decoding();

  it('should decode a party with an endpoint id', () => decode.succeed({ endpointId: { id: '7300010000001', schemeId: '0088' } }));

  it('should decode a party without an endpoint id', () => decode.succeed({}));

  it('should reject an endpoint id without an id', () => decode.fail({ endpointId: {} }, 'Missing key\n  at ["endpointId"]["id"]'));
});
