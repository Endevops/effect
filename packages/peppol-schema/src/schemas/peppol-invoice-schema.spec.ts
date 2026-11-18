import { toCodecXml } from '@endevops/effect-codec-xml';
import { DateTime, Effect, Schema } from 'effect';
// oxlint-disable vitest/expect-expect
import { describe, expect, it } from 'vite-plus/test';

import { decoding } from '#/test/schema-asserts.ts';
import { rootChildElementNames } from '#/test/xsd-sequence.ts';

import { PeppolInvoice } from './peppol-invoice-schema.ts';

const invoiceLine = {
  id: '1',
  invoicedQuantity: { unitCode: 'C62', value: 2 },
  item: { classifiedTaxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } }, name: 'Widget' },
  lineExtensionAmount: { currencyId: 'EUR', value: 100 },
  price: { priceAmount: { currencyId: 'EUR', value: 50 } },
} as const;

const validInvoice = {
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
  customizationId: 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0',
  documentCurrencyCode: 'EUR',
  id: 'INV-001',
  invoiceLines: [invoiceLine],
  invoiceTypeCode: '380',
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

describe('PeppolInvoice', () => {
  const decode = decoding(PeppolInvoice);
  it('should decode a valid invoice', async () => {
    await decode.succeed(validInvoice, {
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
      customizationId: 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0',
      documentCurrencyCode: 'EUR',
      id: 'INV-001',
      invoiceLines: [invoiceLine],
      invoiceTypeCode: '380',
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
              taxableAmount: { currencyId: 'EUR', value: 100 },
              taxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } },
            },
          ],
        },
      ],
    });
  });

  it('should not contains invalid nodes', () => {
    const encoded = Effect.runSync(Schema.decodeEffect(PeppolInvoice)(validInvoice));
    const result = Effect.runSync(Schema.encodeEffect(PeppolInvoice.pipe(toCodecXml()))(encoded));
    expect(result).not.toContain('ubl:customizationId');
    expect(result).not.toContain('ubl:profileId');
  });

  it('should apply default customizationId and profileId when omitted', async () => {
    const { customizationId: _cid, profileId: _pid, ...withoutDefaults } = validInvoice;
    await decode.succeed(withoutDefaults, {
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
      customizationId: 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0',
      documentCurrencyCode: 'EUR',
      id: 'INV-001',
      invoiceLines: [invoiceLine],
      invoiceTypeCode: '380',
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
              taxableAmount: { currencyId: 'EUR', value: 100 },
              taxCategory: { id: 'S', percent: 20, taxSchemeId: { id: 'VAT' } },
            },
          ],
        },
      ],
    });
  });

  it('should reject an invoice without required id', async () => {
    const { id: _id, ...noId } = validInvoice;
    await decode.fail(noId, 'Missing key\n  at ["id"]');
  });

  it('should reject an invoice without invoice type code', async () => {
    const { invoiceTypeCode: _type, ...noType } = validInvoice;
    await decode.fail(noType, 'Missing key\n  at ["invoiceTypeCode"]');
  });

  it('should reject an invoice without invoice lines', async () => {
    await decode.fail({ ...validInvoice, invoiceLines: [] }, 'Expected a value with a length of at least 1\n  at ["invoiceLines"]');
  });

  it('should reject an invoice with an invalid invoice type code', async () => {
    await decode.fail(
      { ...validInvoice, invoiceTypeCode: '999' },
      'Expected "71" | "80" | "82" | "84" | "102" | "218" | "219" | "326" | "331" | "380" | "382" | "383" | "384" | "386" | "388" | "389" | "393" | "395" | "553" | "575" | "623" | "780" | "817" | "870" | "875" | "876" | "877"\n  at ["invoiceTypeCode"]'
    );
  });

  it('should reject an invoice with an invalid due date', async () => {
    await decode.fail({ ...validInvoice, dueDate: 'not-a-date' }, 'Expected a string matching the RegExp ^\\d{4}-\\d{2}-\\d{2}Z?$\n  at ["dueDate"]');
  });

  it('should decode an invoice with optional due date and project reference', async () => {
    await decode.succeed(
      { ...validInvoice, dueDate: '2024-02-15', projectReference: { id: 'PRJ-1' } },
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
        customizationId: 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0',
        documentCurrencyCode: 'EUR',
        dueDate: DateTime.makeUnsafe('2024-02-15'),
        id: 'INV-001',
        invoiceLines: [invoiceLine],
        invoiceTypeCode: '380',
        issueDate: DateTime.makeUnsafe('2024-01-15'),
        legalMonetaryTotal: {
          lineExtensionAmount: { currencyId: 'EUR', value: 100 },
          payableAmount: { currencyId: 'EUR', value: 120 },
          taxExclusiveAmount: { currencyId: 'EUR', value: 100 },
          taxInclusiveAmount: { currencyId: 'EUR', value: 120 },
        },
        profileId: 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
        projectReference: { id: 'PRJ-1' },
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
      }
    );
  });

  describe('xsd sequence', () => {
    it('renders the root children in UBL Invoice sequence order', () => {
      const decoded = Effect.runSync(
        Schema.decodeEffect(PeppolInvoice)({
          ...validInvoice,
          dueDate: '2024-02-15',
          note: 'A note',
          projectReference: { id: 'PRJ-1' },
          taxPointDate: '2024-01-10',
        })
      );
      const xml = Effect.runSync(Schema.encodeEffect(PeppolInvoice.pipe(toCodecXml()))(decoded));

      expect(rootChildElementNames(xml)).toEqual([
        'cbc:CustomizationID',
        'cbc:ProfileID',
        'cbc:ID',
        'cbc:IssueDate',
        'cbc:DueDate',
        'cbc:InvoiceTypeCode',
        'cbc:Note',
        'cbc:TaxPointDate',
        'cbc:DocumentCurrencyCode',
        'cac:ProjectReference',
        'cac:AccountingSupplierParty',
        'cac:AccountingCustomerParty',
        'cac:TaxTotal',
        'cac:LegalMonetaryTotal',
        'cac:InvoiceLine',
      ]);
    });
  });
});
