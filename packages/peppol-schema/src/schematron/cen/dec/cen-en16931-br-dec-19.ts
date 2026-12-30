import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { hasMaxTwoDecimals, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-DEC-19',
  level: 'fatal',
  message: 'The allowed maximum number of decimals for the VAT category taxable amount (BT-116) is 2.',
} as const satisfies SchematronRule;

function evaluateCenEn16931BrDec19(document: PeppolDocument): boolean {
  const passed = Array.every(document.taxTotals, total => Array.every(total.taxSubtotals ?? [], st => hasMaxTwoDecimals(st.taxableAmount.value)));
  return passed;
}

export const validateCenEn16931BrDec19 = schematronRule(rule, evaluateCenEn16931BrDec19);
