import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { hasMaxTwoDecimals, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-DEC-06',
  level: 'fatal',
  message: 'The allowed maximum number of decimals for the Document level charge base amount (BT-100) is 2.',
} as const satisfies SchematronRule;

function evaluateCenEn16931BrDec06(document: PeppolDocument): boolean {
  const passed = Array.every(
    Array.filter(document.allowanceCharges ?? [], ac => Boolean(ac.chargeIndicator)),
    ac => ac.baseAmount === undefined || hasMaxTwoDecimals(ac.baseAmount.value)
  );
  return passed;
}

export const validateCenEn16931BrDec06 = schematronRule(rule, evaluateCenEn16931BrDec06);
