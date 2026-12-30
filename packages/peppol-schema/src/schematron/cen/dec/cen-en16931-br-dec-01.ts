import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { hasMaxTwoDecimals, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-DEC-01',
  level: 'fatal',
  message: 'The allowed maximum number of decimals for the Document level allowance amount (BT-92) is 2.',
} as const satisfies SchematronRule;

function evaluateCenEn16931BrDec01(document: PeppolDocument): boolean {
  const passed = Array.every(
    Array.filter(document.allowanceCharges ?? [], ac => ac.chargeIndicator !== true),
    ac => ac.amount === undefined || hasMaxTwoDecimals(ac.amount.value)
  );
  return passed;
}

export const validateCenEn16931BrDec01 = schematronRule(rule, evaluateCenEn16931BrDec01);
