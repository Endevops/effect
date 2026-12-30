// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import { toCodecXml } from '@endevops/effect-codec-xml';
import * as DateTime from 'effect/DateTime';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';

import { decoding } from '#/test/schema-asserts.ts';
import { rootChildElementNames } from '#/test/xsd-sequence.ts';

import { PeppolInvoiceResponse } from './peppol-invoice-response-schema.ts';

const decodeInvoiceResponse = Schema.decodeEffect(PeppolInvoiceResponse);

const validInvoiceResponse = {
  customizationId: 'urn:fdc:peppol.eu:poacc:trns:invoice_response:3',
  documentResponse: {
    documentReference: { documentTypeCode: '380', id: 'inv021', issueDate: '2018-09-22' },
    issuerParty: { partyIdentification: { id: { id: '123456785', schemeId: '0192' } }, partyName: { name: 'Test Company AS' } },
    response: {
      effectiveDate: '2018-09-24',
      responseCode: 'RE',
      status: [
        {
          statusReasonCode: { value: 'NOA', listId: 'OPStatusAction' },
          statusReason: 'VAT Reference not found',
          condition: [{ attributeId: 'BT-48', description: 'EU123456789' }],
        },
      ],
    },
  },
  id: 'imrid001',
  issueDate: '2017-12-01',
  issueTime: '12:00:00',
  note: 'Please refer to previous email exchange regarding this invoice.',
  profileId: 'urn:fdc:peppol.eu:poacc:bis:invoice_response:3',
  receiverParty: {
    endpointId: { id: '7330001000000', schemeId: '0088' },
    partyIdentification: { id: { id: '987654325', schemeId: '0192' } },
    partyLegalEntity: { registrationName: 'Seller company' },
  },
  senderParty: {
    contact: { electronicMail: 'jj@test-company.dk', name: 'Jens Jensen', telephone: '23232323' },
    endpointId: { id: '5798000012349', schemeId: '0088' },
    partyIdentification: { id: { id: 'DK88776655', schemeId: '0184' } },
    partyLegalEntity: { registrationName: 'Buyer organization' },
  },
} as const;

describe('PeppolInvoiceResponse', () => {
  const decode = decoding(PeppolInvoiceResponse);

  beforeAll(() => {
    vi.useFakeTimers({ now: 0 });
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  it('should decode a valid invoice response', () =>
    decode.succeed(validInvoiceResponse, {
      customizationId: 'urn:fdc:peppol.eu:poacc:trns:invoice_response:3',
      documentResponse: {
        documentReference: { documentTypeCode: '380', id: 'inv021', issueDate: DateTime.makeUnsafe('2018-09-22') },
        issuerParty: { partyIdentification: { id: { id: '123456785', schemeId: '0192' } }, partyName: { name: 'Test Company AS' } },
        response: {
          effectiveDate: DateTime.makeUnsafe('2018-09-24'),
          responseCode: 'RE',
          status: [
            {
              statusReasonCode: { value: 'NOA', listId: 'OPStatusAction' },
              statusReason: 'VAT Reference not found',
              condition: [{ attributeId: 'BT-48', description: 'EU123456789' }],
            },
          ],
        },
      },
      id: 'imrid001',
      issueDate: DateTime.makeUnsafe('2017-12-01'),
      issueTime: DateTime.makeUnsafe('1970-01-01T12:00:00'),
      note: 'Please refer to previous email exchange regarding this invoice.',
      profileId: 'urn:fdc:peppol.eu:poacc:bis:invoice_response:3',
      receiverParty: {
        endpointId: { id: '7330001000000', schemeId: '0088' },
        partyIdentification: { id: { id: '987654325', schemeId: '0192' } },
        partyLegalEntity: { registrationName: 'Seller company' },
      },
      senderParty: {
        contact: { electronicMail: 'jj@test-company.dk', name: 'Jens Jensen', telephone: '23232323' },
        endpointId: { id: '5798000012349', schemeId: '0088' },
        partyIdentification: { id: { id: 'DK88776655', schemeId: '0184' } },
        partyLegalEntity: { registrationName: 'Buyer organization' },
      },
    }));

  it('should decode an invoice response without optional issue time and note', () => {
    const { issueTime: _issueTime, note: _note, ...withoutOptionals } = validInvoiceResponse;
    return decode.succeed(withoutOptionals, {
      customizationId: 'urn:fdc:peppol.eu:poacc:trns:invoice_response:3',
      documentResponse: {
        documentReference: { documentTypeCode: '380', id: 'inv021', issueDate: DateTime.makeUnsafe('2018-09-22') },
        issuerParty: { partyIdentification: { id: { id: '123456785', schemeId: '0192' } }, partyName: { name: 'Test Company AS' } },
        response: {
          effectiveDate: DateTime.makeUnsafe('2018-09-24'),
          responseCode: 'RE',
          status: [
            {
              statusReasonCode: { value: 'NOA', listId: 'OPStatusAction' },
              statusReason: 'VAT Reference not found',
              condition: [{ attributeId: 'BT-48', description: 'EU123456789' }],
            },
          ],
        },
      },
      id: 'imrid001',
      issueDate: DateTime.makeUnsafe('2017-12-01'),
      profileId: 'urn:fdc:peppol.eu:poacc:bis:invoice_response:3',
      receiverParty: {
        endpointId: { id: '7330001000000', schemeId: '0088' },
        partyIdentification: { id: { id: '987654325', schemeId: '0192' } },
        partyLegalEntity: { registrationName: 'Seller company' },
      },
      senderParty: {
        contact: { electronicMail: 'jj@test-company.dk', name: 'Jens Jensen', telephone: '23232323' },
        endpointId: { id: '5798000012349', schemeId: '0088' },
        partyIdentification: { id: { id: 'DK88776655', schemeId: '0184' } },
        partyLegalEntity: { registrationName: 'Buyer organization' },
      },
    });
  });

  it('should reject an invoice response without required id', () => {
    const { id: _id, ...noId } = validInvoiceResponse;
    return decode.fail(noId, 'Missing key\n  at ["id"]');
  });

  it('should reject an invoice response with a message level response profile id', () =>
    decode.fail(
      { ...validInvoiceResponse, profileId: 'urn:fdc:peppol.eu:poacc:bis:mlr:3' },
      'Expected "urn:fdc:peppol.eu:poacc:bis:invoice_response:3"\n  at ["profileId"]'
    ));

  it('should reject an invoice response with an invalid issue time', () =>
    decode.fail({ ...validInvoiceResponse, issueTime: '25:00:00' }, 'Invalid ISO time\n  at ["issueTime"]'));

  it('should reject an invoice response with an unknown response code', () =>
    decode.fail(
      { ...validInvoiceResponse, documentResponse: { ...validInvoiceResponse.documentResponse, response: { responseCode: 'ZZ' } } },
      'Expected "UQ" | "RE" | "CA"\n  at ["documentResponse"]["response"]["responseCode"]\nExpected "AB" | "AP" | "IP" | "PD"\n  at ["documentResponse"]["response"]["responseCode"]'
    ));

  it('should reject an invoice response without a document reference', () => {
    const { documentReference: _documentReference, ...withoutDocumentReference } = validInvoiceResponse.documentResponse;
    return decode.fail(
      { ...validInvoiceResponse, documentResponse: withoutDocumentReference },
      'Missing key\n  at ["documentResponse"]["documentReference"]'
    );
  });

  describe('xsd sequence', () => {
    it('renders the root children in UBL ApplicationResponse sequence order', () => {
      const decoded = Effect.runSync(decodeInvoiceResponse(validInvoiceResponse));
      const xml = Effect.runSync(Schema.encodeEffect(PeppolInvoiceResponse.pipe(toCodecXml()))(decoded));

      expect(rootChildElementNames(xml)).toEqual([
        'cbc:CustomizationID',
        'cbc:ProfileID',
        'cbc:ID',
        'cbc:IssueDate',
        'cbc:IssueTime',
        'cbc:Note',
        'cac:SenderParty',
        'cac:ReceiverParty',
        'cac:DocumentResponse',
      ]);
    });
  });
});
