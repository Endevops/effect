import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getLines, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-64',
  level: 'fatal',
  message: 'The Item standard identifier (BT-157) shall have a Scheme identifier.',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br64(document: PeppolDocument): boolean {
  const passed = Array.every(
    getLines(document),
    line => line.item.standardItemIdentification === undefined || typeof line.item.standardItemIdentification.id.schemeId === 'string'
  );
  return passed;
}

export const validateCenEn16931Br64 = schematronRule(rule, evaluateCenEn16931Br64);
