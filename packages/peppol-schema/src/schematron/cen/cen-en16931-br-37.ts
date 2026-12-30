import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-37',
  level: 'fatal',
  message: 'Each Document level charge (BG-21) shall have a Document level charge VAT category code (BT-102).',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br37(document: PeppolDocument): boolean {
  const passed = Array.every(
    Array.filter(document.allowanceCharges ?? [], ac => Boolean(ac.chargeIndicator)),
    ac => typeof ac.taxCategory?.id === 'string' && String.toUpperCase(ac.taxCategory.taxSchemeId.id) === 'VAT'
  );
  return passed;
}

export const validateCenEn16931Br37 = schematronRule(rule, evaluateCenEn16931Br37);
