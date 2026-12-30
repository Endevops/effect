import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'IS-R-001',
  level: 'warning',
  message: '[IS-R-001]-If seller is icelandic then invoice type should be 380 or 381',
} as const satisfies SchematronRule;

const ALLOWED_CODES = /*@__PURE__*/ new Set(['380', '381']);

function evaluateIsR001(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'IS') {
    return true;
  }
  const code = 'invoiceTypeCode' in document ? document.invoiceTypeCode : 'creditNoteTypeCode' in document ? document.creditNoteTypeCode : undefined;
  return code !== undefined && !String.includes(' ')(code) && ALLOWED_CODES.has(code);
}

export const validateIsR001 = schematronRule(rule, evaluateIsR001);
