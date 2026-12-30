import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = { id: 'PEPPOL-EN16931-R001', level: 'fatal', message: 'Business process MUST be provided.' } as const satisfies SchematronRule;

function evaluatePeppolEn16931R001(document: PeppolDocument): boolean {
  return typeof document.profileId === 'string' && String.trim(document.profileId) !== '';
}

export const validatePeppolEn16931R001 = schematronRule(rule, evaluatePeppolEn16931R001);
