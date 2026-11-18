import { Array, Record, String } from 'effect';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = { id: 'PEPPOL-EN16931-R008', level: 'fatal', message: 'Document MUST not contain empty elements.' } as const satisfies SchematronRule;

function containsEmptyElement(value: unknown): boolean {
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === 'string') {
    return String.trim(value) === '';
  }
  if (Array.isArray(value)) {
    return Array.some(value, containsEmptyElement);
  }
  if (typeof value === 'object') {
    return Array.some(Record.values(value as Record<string, unknown>), containsEmptyElement);
  }
  return false;
}

function evaluatePeppolEn16931R008(document: PeppolDocument): boolean {
  return !containsEmptyElement(document);
}

export const validatePeppolEn16931R008 = schematronRule(rule, evaluatePeppolEn16931R008);
