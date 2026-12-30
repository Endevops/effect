import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-CO-21',
  level: 'fatal',
  message:
    'Each Document level allowance (BG-20) shall contain a Document level allowance reason (BT-97) or a Document level allowance reason code (BT-98), or both.',
} as const satisfies SchematronRule;

function evaluateCenEn16931BrCo21(document: PeppolDocument): boolean {
  const passed = Array.every(
    Array.filter(document.allowanceCharges ?? [], ac => ac.chargeIndicator !== true),
    ac => typeof ac.allowanceChargeReason === 'string' || typeof ac.allowanceChargeReasonCode === 'string'
  );
  return passed;
}

export const validateCenEn16931BrCo21 = schematronRule(rule, evaluateCenEn16931BrCo21);
