import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-09',
  level: 'fatal',
  message: 'The Seller postal address (BG-5) shall contain a Seller country code (BT-40).',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br09(document: PeppolDocument): boolean {
  const passed =
    typeof document.accountingSupplierParty.party.postalAddress.countryCode.identificationCode === 'string' &&
    String.trim(document.accountingSupplierParty.party.postalAddress.countryCode.identificationCode) !== '';
  return passed;
}

export const validateCenEn16931Br09 = schematronRule(rule, evaluateCenEn16931Br09);
