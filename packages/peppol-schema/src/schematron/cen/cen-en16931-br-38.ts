import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-38',
  level: 'fatal',
  message: 'Each Document level charge (BG-21) shall have a Document level charge reason (BT-104) or a Document level charge reason code (BT-105).',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br38(document: PeppolDocument): boolean {
  const passed = Array.every(
    Array.filter(document.allowanceCharges ?? [], ac => Boolean(ac.chargeIndicator)),
    ac => typeof ac.allowanceChargeReason === 'string' || typeof ac.allowanceChargeReasonCode === 'string'
  );
  return passed;
}

export const validateCenEn16931Br38 = schematronRule(rule, evaluateCenEn16931Br38);
