import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-47',
  level: 'fatal',
  message: 'Each VAT breakdown (BG-23) shall be defined through a VAT category code (BT-118).',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br47(document: PeppolDocument): boolean {
  const passed = Array.every(document.taxTotals, total =>
    Array.every(total.taxSubtotals ?? [], st => typeof st.taxCategory?.id === 'string' && String.toUpperCase(st.taxCategory.taxSchemeId.id) === 'VAT')
  );
  return passed;
}

export const validateCenEn16931Br47 = schematronRule(rule, evaluateCenEn16931Br47);
