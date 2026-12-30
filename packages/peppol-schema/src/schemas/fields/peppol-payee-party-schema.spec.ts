// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolPayeeParty } from './peppol-payee-party-schema.ts';

describe('PeppolPayeeParty', () => {
  const testSchema = new TestSchema.Asserts(PeppolPayeeParty);
  const decode = testSchema.decoding();

  it('should parse a party name only', () => decode.succeed({ partyName: { name: 'Payee Ltd' } }));

  it('should parse with optional party identification and legal entity', () =>
    decode.succeed({
      partyName: { name: 'Payee Ltd' },
      partyIdentification: { id: { id: '7300010000001', schemeId: '0088' } },
      partyLegalEntity: { companyId: { id: 'FR932874294', schemeId: '0002' } },
    }));

  it('should reject a missing partyName', () => decode.fail({}, 'Missing key\n  at ["partyName"]'));

  it('should reject a party identification without an id', () =>
    decode.fail({ partyName: { name: 'Payee Ltd' }, partyIdentification: { id: {} } }, 'Missing key\n  at ["partyIdentification"]["id"]["id"]'));
});
