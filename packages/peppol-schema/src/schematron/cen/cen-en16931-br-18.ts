import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-18',
  level: 'fatal',
  message:
    'The Seller tax representative name (BT-62) shall be provided in the Invoice, if the Seller (BG-4) has a Seller tax representative party (BG-11)',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br18(document: PeppolDocument): boolean {
  const passed =
    document.taxRepresentativeParty === undefined ||
    (typeof document.taxRepresentativeParty.partyName?.name === 'string' && String.trim(document.taxRepresentativeParty.partyName.name) !== '');
  return passed;
}

export const validateCenEn16931Br18 = schematronRule(rule, evaluateCenEn16931Br18);
