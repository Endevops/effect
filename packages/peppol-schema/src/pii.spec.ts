import { describe, expect, it } from '@effect/vitest';
import { toCodecXml } from '@endevops/effect-codec-xml';
import * as Digest from 'effect/crypto/Digest';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import { readFileSync } from 'node:fs';

import { piiToken, redactPii, redactPiiXml } from '#/pii.ts';
import { PeppolDocumentSchema } from '#/schemas/peppol-document-schema.ts';
import { PeppolInvoice } from '#/schemas/peppol-invoice-schema.ts';

const xml = readFileSync(new URL('../test/files/v3/invoice/Allowance-example.xml', import.meta.url), 'utf8');
const salt = 'test-salt';
const decodeInvoice = Schema.decodeEffect(PeppolInvoice.pipe(toCodecXml()));
const decodeDocument = Schema.decodeEffect(PeppolDocumentSchema);

describe('redactPii', () => {
  it.effect('replaces PII leaves and keeps the document decodable', () =>
    Effect.gen(function* () {
      const invoice = yield* decodeInvoice(xml);
      const safe = yield* redactPii(PeppolInvoice, invoice, salt);

      const contact = invoice.accountingCustomerParty.party.contact;
      const email = contact?.electronicMail;
      const contactName = contact?.name;
      const streetName = invoice.accountingCustomerParty.party.postalAddress.streetName;
      if (email === undefined || contactName === undefined || streetName === undefined) {
        throw new Error('fixture is missing contact email, contact name or street name');
      }
      expect(safe.accountingCustomerParty.party.contact?.electronicMail).toBe(yield* piiToken(email, salt));
      expect(safe.accountingCustomerParty.party.contact?.name).toBe(yield* piiToken(contactName, salt));
      expect(safe.accountingCustomerParty.party.postalAddress.streetName).toBe(yield* piiToken(streetName, salt));
      expect(safe.id).toBe(yield* piiToken(invoice.id, salt));
      expect(safe.documentCurrencyCode).not.toBe(invoice.documentCurrencyCode);
      expect(safe.documentCurrencyCode).toMatch(/^[A-Z]{3}$/);
      expect(safe.legalMonetaryTotal.payableAmount.value).toBe(0);
    }).pipe(Effect.provide(Digest.layerWebCrypto))
  );

  it.effect('is deterministic per salt and changes with the salt', () =>
    Effect.gen(function* () {
      const invoice = yield* decodeInvoice(xml);
      expect(yield* redactPii(PeppolInvoice, invoice, salt)).toEqual(yield* redactPii(PeppolInvoice, invoice, salt));
      expect(yield* piiToken('lj@buyer.se', salt)).not.toBe(yield* piiToken('lj@buyer.se', 'other-salt'));
    }).pipe(Effect.provide(Digest.layerWebCrypto))
  );

  it.effect('redacts XML and leaves no original values behind', () =>
    Effect.gen(function* () {
      const safeXml = yield* redactPiiXml(xml, salt);

      expect(safeXml).not.toContain('Lisa Johnson');
      expect(safeXml).not.toContain('lj@buyer.se');
      expect(safeXml).toContain('pii_');
      yield* decodeDocument(safeXml);
    }).pipe(Effect.provide(Digest.layerWebCrypto))
  );
});
