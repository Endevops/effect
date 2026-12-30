import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getLines, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-25',
  level: 'fatal',
  message: 'Each Invoice line (BG-25) shall contain the Item name (BT-153).',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br25(document: PeppolDocument): boolean {
  const passed = Array.every(getLines(document), line => typeof line.item.name === 'string' && String.trim(line.item.name) !== '');
  return passed;
}

export const validateCenEn16931Br25 = schematronRule(rule, evaluateCenEn16931Br25);
