import { toCodecXml } from '@endevops/effect-codec-xml';
import { Schema } from 'effect';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';

import { piiToken, redactPii, redactPiiXml } from '#/pii.ts';
import { PeppolDocumentSchema } from '#/schemas/peppol-document-schema.ts';
import { PeppolInvoice } from '#/schemas/peppol-invoice-schema.ts';

const xml = readFileSync(new URL('../test/files/v3/invoice/Allowance-example.xml', import.meta.url), 'utf8');
const salt = 'test-salt';

describe('redactPii', () => {
  it('replaces PII leaves and keeps the document decodable', () => {
    const invoice = Schema.decodeUnknownSync(PeppolInvoice.pipe(toCodecXml()))(xml);
    const safe = redactPii(PeppolInvoice, invoice, salt);

    expect(safe.accountingCustomerParty.party.contact?.electronicMail).toBe(
      piiToken(invoice.accountingCustomerParty.party.contact!.electronicMail!, salt)
    );
    expect(safe.accountingCustomerParty.party.contact?.name).toBe(piiToken(invoice.accountingCustomerParty.party.contact!.name!, salt));
    expect(safe.accountingCustomerParty.party.postalAddress.streetName).toBe(
      piiToken(invoice.accountingCustomerParty.party.postalAddress.streetName!, salt)
    );
    expect(safe.id).toBe(piiToken(invoice.id, salt));
    expect(safe.documentCurrencyCode).not.toBe(invoice.documentCurrencyCode);
    expect(safe.documentCurrencyCode).toMatch(/^[A-Z]{3}$/);
    expect(safe.legalMonetaryTotal.payableAmount.value).toBe(0);
  });

  it('is deterministic per salt and changes with the salt', () => {
    const invoice = Schema.decodeUnknownSync(PeppolInvoice.pipe(toCodecXml()))(xml);
    expect(redactPii(PeppolInvoice, invoice, salt)).toEqual(redactPii(PeppolInvoice, invoice, salt));
    expect(piiToken('lj@buyer.se', salt)).not.toBe(piiToken('lj@buyer.se', 'other-salt'));
  });

  it('redacts XML and leaves no original values behind', () => {
    const safeXml = redactPiiXml(xml, salt);

    expect(safeXml).not.toContain('Lisa Johnson');
    expect(safeXml).not.toContain('lj@buyer.se');
    expect(safeXml).toContain('pii_');
    expect(() => Schema.decodeUnknownSync(PeppolDocumentSchema)(safeXml)).not.toThrow();
  });
});
