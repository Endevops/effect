import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getLines, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-42',
  level: 'fatal',
  message:
    'Each Invoice line allowance (BG-27) shall have an Invoice line allowance reason (BT-139) or an Invoice line allowance reason code (BT-140).',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br42(document: PeppolDocument): boolean {
  const passed = Array.every(getLines(document), line =>
    Array.every(
      Array.filter(line.allowanceCharges ?? [], ac => !ac.chargeIndicator),
      ac => typeof ac.allowanceChargeReason === 'string' || typeof ac.allowanceChargeReasonCode === 'string'
    )
  );
  return passed;
}

export const validateCenEn16931Br42 = schematronRule(rule, evaluateCenEn16931Br42);
