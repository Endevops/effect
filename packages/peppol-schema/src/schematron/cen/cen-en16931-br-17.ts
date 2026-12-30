import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-17',
  level: 'fatal',
  message: 'The Payee name (BT-59) shall be provided in the Invoice, if the Payee (BG-10) is different from the Seller (BG-4)',
} as const satisfies SchematronRule;

function payeeIdentificationDiffers(document: PeppolDocument): boolean {
  if (document.payeeParty === undefined) return false;
  return (
    document.payeeParty.partyIdentification?.id?.id === undefined ||
    document.payeeParty.partyIdentification.id.id !== document.accountingSupplierParty.party.partyIdentification?.id?.id
  );
}

function payeeDiffersFromSeller(document: PeppolDocument): boolean {
  if (document.payeeParty === undefined) return false;
  const payeeName = document.payeeParty.partyName.name;
  return (
    typeof payeeName === 'string' &&
    String.trim(payeeName) !== '' &&
    payeeName !== document.accountingSupplierParty.party.partyLegalEntity.registrationName &&
    payeeIdentificationDiffers(document)
  );
}

function evaluateCenEn16931Br17(document: PeppolDocument): boolean {
  return document.payeeParty === undefined || payeeDiffersFromSeller(document);
}

export const validateCenEn16931Br17 = schematronRule(rule, evaluateCenEn16931Br17);
