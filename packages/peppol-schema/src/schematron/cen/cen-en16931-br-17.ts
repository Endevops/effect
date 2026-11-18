import { String } from 'effect';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-17',
  level: 'fatal',
  message: 'The Payee name (BT-59) shall be provided in the Invoice, if the Payee (BG-10) is different from the Seller (BG-4)',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br17(document: PeppolDocument): boolean {
  const passed =
    !document.payeeParty ||
    (typeof document.payeeParty.partyName.name === 'string' &&
      String.trim(document.payeeParty.partyName.name) !== '' &&
      document.payeeParty.partyName.name !== document.accountingSupplierParty.party.partyLegalEntity.registrationName &&
      (document.payeeParty.partyIdentification?.id?.id === undefined ||
        document.payeeParty.partyIdentification.id.id !== document.accountingSupplierParty.party.partyIdentification?.id?.id));
  return passed;
}

export const validateCenEn16931Br17 = schematronRule(rule, evaluateCenEn16931Br17);
