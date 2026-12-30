import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-01',
  level: 'fatal',
  message: 'An Invoice shall have a Specification identifier (BT-24).',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br01(document: PeppolDocument): boolean {
  const passed = typeof document.customizationId === 'string' && String.trim(document.customizationId) !== '';
  return passed;
}

export const validateCenEn16931Br01 = schematronRule(rule, evaluateCenEn16931Br01);
