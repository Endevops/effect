// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import { toCodecXml } from '@endevops/effect-codec-xml';
import * as DateTime from 'effect/DateTime';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';

import { decoding } from '#/test/schema-asserts.ts';
import { rootChildElementNames } from '#/test/xsd-sequence.ts';

import { PeppolMessageLevelResponse } from './peppol-message-level-response-schema.ts';

const decodeMessageLevelResponse = Schema.decodeEffect(PeppolMessageLevelResponse);

const lineResponse = {
  lineReference: { lineId: '/Catalogue/cac:CatalogueLine[3]' },
  response: { responseCode: 'RE', description: 'Validation gives error', status: { statusReasonCode: 'BV' } },
} as const;

const validMessageLevelResponse = {
  customizationId: 'urn:fdc:peppol.eu:poacc:trns:mlr:3',
  documentResponse: {
    documentReference: { documentTypeCode: '9', id: 'EnvelopeID-12456789', versionId: '2' },
    lineResponse: [lineResponse],
    response: { description: 'Rejected due to validation errors', responseCode: 'RE' },
  },
  id: 'MLR-ID123',
  issueDate: '2016-08-15',
  issueTime: '12:00:00',
  profileId: 'urn:fdc:peppol.eu:poacc:bis:mlr:3',
  receiverParty: { endpointId: { id: '7315458756328', schemeId: '0088' } },
  senderParty: { endpointId: { id: '7300010000001', schemeId: '0088' } },
} as const;

describe('PeppolMessageLevelResponse', () => {
  const decode = decoding(PeppolMessageLevelResponse);

  beforeAll(() => {
    vi.useFakeTimers({ now: 0 });
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  it('should decode a valid message level response', () =>
    decode.succeed(validMessageLevelResponse, {
      customizationId: 'urn:fdc:peppol.eu:poacc:trns:mlr:3',
      documentResponse: {
        documentReference: { documentTypeCode: '9', id: 'EnvelopeID-12456789', versionId: '2' },
        lineResponse: [lineResponse],
        response: { description: 'Rejected due to validation errors', responseCode: 'RE' },
      },
      id: 'MLR-ID123',
      issueDate: DateTime.makeUnsafe('2016-08-15'),
      issueTime: DateTime.makeUnsafe('1970-01-01T12:00:00'),
      profileId: 'urn:fdc:peppol.eu:poacc:bis:mlr:3',
      receiverParty: { endpointId: { id: '7315458756328', schemeId: '0088' } },
      senderParty: { endpointId: { id: '7300010000001', schemeId: '0088' } },
    }));

  it('should decode a message level response without optional issue time', () => {
    const { issueTime: _issueTime, ...withoutIssueTime } = validMessageLevelResponse;
    return decode.succeed(withoutIssueTime, {
      customizationId: 'urn:fdc:peppol.eu:poacc:trns:mlr:3',
      documentResponse: {
        documentReference: { documentTypeCode: '9', id: 'EnvelopeID-12456789', versionId: '2' },
        lineResponse: [lineResponse],
        response: { description: 'Rejected due to validation errors', responseCode: 'RE' },
      },
      id: 'MLR-ID123',
      issueDate: DateTime.makeUnsafe('2016-08-15'),
      profileId: 'urn:fdc:peppol.eu:poacc:bis:mlr:3',
      receiverParty: { endpointId: { id: '7315458756328', schemeId: '0088' } },
      senderParty: { endpointId: { id: '7300010000001', schemeId: '0088' } },
    });
  });

  it('should reject a message level response without required id', () => {
    const { id: _id, ...noId } = validMessageLevelResponse;
    return decode.fail(noId, 'Missing key\n  at ["id"]');
  });

  it('should reject a message level response with an invalid profile id', () =>
    decode.fail({ ...validMessageLevelResponse, profileId: 'urn:not:valid' }, 'Expected "urn:fdc:peppol.eu:poacc:bis:mlr:3"\n  at ["profileId"]'));

  it('should reject a message level response with an invalid issue time', () =>
    decode.fail({ ...validMessageLevelResponse, issueTime: '25:00:00' }, 'Invalid ISO time\n  at ["issueTime"]'));

  it('should reject a message level response with an invalid issue date', () =>
    decode.fail(
      { ...validMessageLevelResponse, issueDate: 'not-a-date' },
      'Expected a string matching the RegExp ^\\d{4}-\\d{2}-\\d{2}Z?$\n  at ["issueDate"]'
    ));

  describe('xsd sequence', () => {
    it('renders the root children in UBL ApplicationResponse sequence order', () => {
      const decoded = Effect.runSync(decodeMessageLevelResponse(validMessageLevelResponse));
      const xml = Effect.runSync(Schema.encodeEffect(PeppolMessageLevelResponse.pipe(toCodecXml()))(decoded));

      expect(rootChildElementNames(xml)).toEqual([
        'cbc:CustomizationID',
        'cbc:ProfileID',
        'cbc:ID',
        'cbc:IssueDate',
        'cbc:IssueTime',
        'cac:SenderParty',
        'cac:ReceiverParty',
        'cac:DocumentResponse',
      ]);
    });
  });
});
