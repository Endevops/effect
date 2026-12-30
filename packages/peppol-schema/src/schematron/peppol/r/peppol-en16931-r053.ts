import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-EN16931-R053',
  level: 'fatal',
  message: 'Only one tax total with tax subtotals MUST be provided.',
} as const satisfies SchematronRule;

function evaluatePeppolEn16931R053(document: PeppolDocument): boolean {
  const withSubtotals = Array.filter(document.taxTotals, total => (total.taxSubtotals?.length ?? 0) > 0);
  return withSubtotals.length === 1;
}

export const validatePeppolEn16931R053 = schematronRule(rule, evaluatePeppolEn16931R053);
