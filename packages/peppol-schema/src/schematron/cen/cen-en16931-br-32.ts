import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-32',
  level: 'fatal',
  message: 'Each Document level allowance (BG-20) shall have a Document level allowance VAT category code (BT-95).',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br32(document: PeppolDocument): boolean {
  const passed = Array.every(
    Array.filter(document.allowanceCharges ?? [], ac => ac.chargeIndicator !== true),
    ac => typeof ac.taxCategory?.id === 'string' && String.toUpperCase(ac.taxCategory.taxSchemeId.id) === 'VAT'
  );
  return passed;
}

export const validateCenEn16931Br32 = schematronRule(rule, evaluateCenEn16931Br32);
