import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-04',
  level: 'fatal',
  message: 'An Invoice shall have an Invoice type code (BT-3).',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br04(document: PeppolDocument): boolean {
  const passed =
    ('invoiceTypeCode' in document && typeof document.invoiceTypeCode === 'string' && String.isNonEmpty(String.trim(document.invoiceTypeCode))) ||
    ('creditNoteTypeCode' in document &&
      typeof document.creditNoteTypeCode === 'string' &&
      String.isNonEmpty(String.trim(document.creditNoteTypeCode)));
  return passed;
}

export const validateCenEn16931Br04 = schematronRule(rule, evaluateCenEn16931Br04);
