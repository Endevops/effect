import * as Array from 'effect/Array';
import * as Record from 'effect/Record';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = { id: 'PEPPOL-EN16931-R008', level: 'fatal', message: 'Document MUST not contain empty elements.' } as const satisfies SchematronRule;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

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
  if (isRecord(value)) {
    return Array.some(Record.values(value), containsEmptyElement);
  }
  return false;
}

function evaluatePeppolEn16931R008(document: PeppolDocument): boolean {
  return !containsEmptyElement(document);
}

export const validatePeppolEn16931R008 = schematronRule(rule, evaluatePeppolEn16931R008);
