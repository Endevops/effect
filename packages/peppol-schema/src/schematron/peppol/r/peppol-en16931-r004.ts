import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-EN16931-R004',
  level: 'fatal',
  message: "Specification identifier MUST have the value 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0'.",
} as const satisfies SchematronRule;

const CUSTOMIZATION_ID_PREFIX = 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0';

function evaluatePeppolEn16931R004(document: PeppolDocument): boolean {
  const customizationId = typeof document.customizationId === 'string' ? String.trim(document.customizationId) : '';
  return String.startsWith(CUSTOMIZATION_ID_PREFIX)(customizationId);
}

export const validatePeppolEn16931R004 = schematronRule(rule, evaluatePeppolEn16931R004);
