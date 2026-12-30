import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getLines, hasMaxTwoDecimals, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-DEC-25',
  level: 'fatal',
  message: 'The allowed maximum number of decimals for the Invoice line allowance base amount (BT-137) is 2.',
} as const satisfies SchematronRule;

function evaluateCenEn16931BrDec25(document: PeppolDocument): boolean {
  const passed = Array.every(getLines(document), line =>
    Array.every(
      Array.filter(line.allowanceCharges ?? [], ac => !ac.chargeIndicator),
      ac => ac.baseAmount === undefined || hasMaxTwoDecimals(ac.baseAmount.value)
    )
  );
  return passed;
}

export const validateCenEn16931BrDec25 = schematronRule(rule, evaluateCenEn16931BrDec25);
