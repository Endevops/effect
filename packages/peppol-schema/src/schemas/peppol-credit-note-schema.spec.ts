import { toCodecXml } from '@endevops/effect-codec-xml';
import * as DateTime from 'effect/DateTime';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import { describe, expect, it } from 'vite-plus/test';

import { PeppolCreditNote } from '#/schemas/peppol-credit-note-schema.ts';

const decodeCreditNote = Schema.decodeEffect(PeppolCreditNote);
import { decoding } from '#/test/schema-asserts.ts';
import { rootChildElementNames } from '#/test/xsd-sequence.ts';

const validCreditNote = {
  accountingCustomerParty: {
    party: {
      endpointId: { id: '9876543210', schemeId: '0088' },
      partyLegalEntity: { registrationName: 'Buyer Company SA' },
      postalAddress: { cityName: 'Paris', countryCode: { identificationCode: 'FR' } },
    },
  },
  accountingSupplierParty: {
    party: {
      endpointId: { id: '1234567890', schemeId: '0088' },
      partyLegalEntity: { registrationName: 'Seller Company Ltd' },
      postalAddress: { cityName: 'London', countryCode: { identificationCode: 'GB' }, postalZone: 'W1G 8LZ', streetName: 'Main Street 1' },
    },
  },
  creditNoteLines: [
    {
      creditedQuantity: { unitCode: 'C62', value: 2 },
      id: '1',
      item: { classifiedTaxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } }, name: 'Widget' },
      lineExtensionAmount: { currencyId: 'EUR', value: 100 },
      price: { priceAmount: { currencyId: 'EUR', value: 50 } },
    },
  ],
  creditNoteTypeCode: '381',
  customizationId: 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0',
  documentCurrencyCode: 'EUR',
  id: 'CN-001',
  issueDate: '2024-01-15',
  legalMonetaryTotal: {
    lineExtensionAmount: { currencyId: 'EUR', value: 100 },
    payableAmount: { currencyId: 'EUR', value: 120 },
    taxExclusiveAmount: { currencyId: 'EUR', value: 100 },
    taxInclusiveAmount: { currencyId: 'EUR', value: 120 },
  },
  profileId: 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
  taxTotals: [
    {
      taxAmount: { currencyId: 'EUR', value: 20 },
      taxSubtotals: [
        {
          taxAmount: { currencyId: 'EUR', value: 20 },
          taxableAmount: { currencyId: 'EUR', value: 100 },
          taxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } },
        },
      ],
    },
  ],
} as const;

describe('PeppolCreditNote', () => {
  const decode = decoding(PeppolCreditNote, { parseOptions: { errors: 'all' } });
  it('should parse valid credit note', () =>
    decode.succeed(validCreditNote, {
      accountingCustomerParty: {
        party: {
          endpointId: { id: '9876543210', schemeId: '0088' },
          partyLegalEntity: { registrationName: 'Buyer Company SA' },
          postalAddress: { cityName: 'Paris', countryCode: { identificationCode: 'FR' } },
        },
      },
      accountingSupplierParty: {
        party: {
          endpointId: { id: '1234567890', schemeId: '0088' },
          partyLegalEntity: { registrationName: 'Seller Company Ltd' },
          postalAddress: { cityName: 'London', countryCode: { identificationCode: 'GB' }, postalZone: 'W1G 8LZ', streetName: 'Main Street 1' },
        },
      },
      creditNoteLines: [
        {
          creditedQuantity: { unitCode: 'C62', value: 2 },
          id: '1',
          item: { classifiedTaxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } }, name: 'Widget' },
          lineExtensionAmount: { currencyId: 'EUR', value: 100 },
          price: { priceAmount: { currencyId: 'EUR', value: 50 } },
        },
      ],
      creditNoteTypeCode: '381',
      customizationId: 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0',
      documentCurrencyCode: 'EUR',
      id: 'CN-001',
      issueDate: DateTime.makeUnsafe('2024-01-15'),
      legalMonetaryTotal: {
        lineExtensionAmount: { currencyId: 'EUR', value: 100 },
        payableAmount: { currencyId: 'EUR', value: 120 },
        taxExclusiveAmount: { currencyId: 'EUR', value: 100 },
        taxInclusiveAmount: { currencyId: 'EUR', value: 120 },
      },
      profileId: 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
      taxTotals: [
        {
          taxAmount: { currencyId: 'EUR', value: 20 },
          taxSubtotals: [
            {
              taxAmount: { currencyId: 'EUR', value: 20 },
              taxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } },
              taxableAmount: { currencyId: 'EUR', value: 100 },
            },
          ],
        },
      ],
    }));

  it('should reject credit note without required id', () => {
    const { id: _id, ...noId } = validCreditNote;
    return decode.fail(noId, 'Missing key\n  at ["id"]');
  });

  it('should reject credit note without credit note lines', () =>
    decode.fail({ ...validCreditNote, creditNoteLines: [] }, 'Expected a value with a length of at least 1\n  at ["creditNoteLines"]'));

  it('should reject credit note with invalid credit note type code', () =>
    decode.fail({ ...validCreditNote, creditNoteTypeCode: '999' }, 'Expected "81" | "83" | "381" | "396" | "532"\n  at ["creditNoteTypeCode"]'));

  it('should reject credit note with invalid issue date', () =>
    decode.fail(
      { ...validCreditNote, issueDate: 'not-a-date' },
      'Expected a string matching the RegExp ^\\d{4}-\\d{2}-\\d{2}Z?$\n  at ["issueDate"]'
    ));

  it('should parse credit note with optional fields', () =>
    decode.succeed(
      { ...validCreditNote, note: 'Credit note for returned goods', buyerReference: 'ref-001', orderReference: { id: 'PO-001' } },
      {
        accountingCustomerParty: {
          party: {
            endpointId: { id: '9876543210', schemeId: '0088' },
            partyLegalEntity: { registrationName: 'Buyer Company SA' },
            postalAddress: { cityName: 'Paris', countryCode: { identificationCode: 'FR' } },
          },
        },
        accountingSupplierParty: {
          party: {
            endpointId: { id: '1234567890', schemeId: '0088' },
            partyLegalEntity: { registrationName: 'Seller Company Ltd' },
            postalAddress: { cityName: 'London', countryCode: { identificationCode: 'GB' }, postalZone: 'W1G 8LZ', streetName: 'Main Street 1' },
          },
        },
        buyerReference: 'ref-001',
        creditNoteLines: [
          {
            creditedQuantity: { unitCode: 'C62', value: 2 },
            id: '1',
            item: { classifiedTaxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } }, name: 'Widget' },
            lineExtensionAmount: { currencyId: 'EUR', value: 100 },
            price: { priceAmount: { currencyId: 'EUR', value: 50 } },
          },
        ],
        creditNoteTypeCode: '381',
        customizationId: 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0',
        documentCurrencyCode: 'EUR',
        id: 'CN-001',
        issueDate: DateTime.makeUnsafe('2024-01-15'),
        legalMonetaryTotal: {
          lineExtensionAmount: { currencyId: 'EUR', value: 100 },
          payableAmount: { currencyId: 'EUR', value: 120 },
          taxExclusiveAmount: { currencyId: 'EUR', value: 100 },
          taxInclusiveAmount: { currencyId: 'EUR', value: 120 },
        },
        note: 'Credit note for returned goods',
        orderReference: { id: 'PO-001' },
        profileId: 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
        taxTotals: [
          {
            taxAmount: { currencyId: 'EUR', value: 20 },
            taxSubtotals: [
              {
                taxAmount: { currencyId: 'EUR', value: 20 },
                taxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } },
                taxableAmount: { currencyId: 'EUR', value: 100 },
              },
            ],
          },
        ],
      }
    ));

  it('should apply default customizationId when omitted', () => {
    const { customizationId: _cid, ...noCustomization } = validCreditNote;
    return decode.succeed(noCustomization, {
      accountingCustomerParty: {
        party: {
          endpointId: { id: '9876543210', schemeId: '0088' },
          partyLegalEntity: { registrationName: 'Buyer Company SA' },
          postalAddress: { cityName: 'Paris', countryCode: { identificationCode: 'FR' } },
        },
      },
      accountingSupplierParty: {
        party: {
          endpointId: { id: '1234567890', schemeId: '0088' },
          partyLegalEntity: { registrationName: 'Seller Company Ltd' },
          postalAddress: { cityName: 'London', countryCode: { identificationCode: 'GB' }, postalZone: 'W1G 8LZ', streetName: 'Main Street 1' },
        },
      },
      creditNoteLines: [
        {
          creditedQuantity: { unitCode: 'C62', value: 2 },
          id: '1',
          item: { classifiedTaxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } }, name: 'Widget' },
          lineExtensionAmount: { currencyId: 'EUR', value: 100 },
          price: { priceAmount: { currencyId: 'EUR', value: 50 } },
        },
      ],
      creditNoteTypeCode: '381',
      customizationId: 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0',
      documentCurrencyCode: 'EUR',
      id: 'CN-001',
      issueDate: DateTime.makeUnsafe('2024-01-15'),
      legalMonetaryTotal: {
        lineExtensionAmount: { currencyId: 'EUR', value: 100 },
        payableAmount: { currencyId: 'EUR', value: 120 },
        taxExclusiveAmount: { currencyId: 'EUR', value: 100 },
        taxInclusiveAmount: { currencyId: 'EUR', value: 120 },
      },
      profileId: 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
      taxTotals: [
        {
          taxAmount: { currencyId: 'EUR', value: 20 },
          taxSubtotals: [
            {
              taxAmount: { currencyId: 'EUR', value: 20 },
              taxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } },
              taxableAmount: { currencyId: 'EUR', value: 100 },
            },
          ],
        },
      ],
    });
  });

  it('should not contains invalid nodes', () => {
    const encoded = Effect.runSync(decodeCreditNote(validCreditNote));
    const result = Effect.runSync(Schema.encodeEffect(PeppolCreditNote.pipe(toCodecXml()))(encoded));
    expect(result).not.toContain('ubl:customizationId');
    expect(result).not.toContain('ubl:profileId');
  });

  describe('xsd sequence', () => {
    it('renders the root children in UBL CreditNote sequence order', () => {
      const decoded = Effect.runSync(
        decodeCreditNote({ ...validCreditNote, note: 'A note', orderReference: { id: 'PO-001' }, taxPointDate: '2024-01-10' })
      );
      const xml = Effect.runSync(Schema.encodeEffect(PeppolCreditNote.pipe(toCodecXml()))(decoded));

      expect(rootChildElementNames(xml)).toEqual([
        'cbc:CustomizationID',
        'cbc:ProfileID',
        'cbc:ID',
        'cbc:IssueDate',
        'cbc:TaxPointDate',
        'cbc:CreditNoteTypeCode',
        'cbc:Note',
        'cbc:DocumentCurrencyCode',
        'cac:OrderReference',
        'cac:AccountingSupplierParty',
        'cac:AccountingCustomerParty',
        'cac:TaxTotal',
        'cac:LegalMonetaryTotal',
        'cac:CreditNoteLine',
      ]);
    });
  });
});
