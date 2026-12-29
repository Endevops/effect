import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-EN16931-R005',
  level: 'fatal',
  message: 'VAT accounting currency code MUST be different from invoice currency code when provided.',
} as const satisfies SchematronRule;

function evaluatePeppolEn16931R005(document: PeppolDocument): boolean {
  if (document.taxCurrencyCode === undefined || document.taxCurrencyCode.length === 0) {
    return true;
  }
  return document.taxCurrencyCode !== document.documentCurrencyCode;
}

export const validatePeppolEn16931R005 = schematronRule(rule, evaluatePeppolEn16931R005);
