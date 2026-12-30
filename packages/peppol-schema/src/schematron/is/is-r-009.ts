import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'IS-R-009',
  level: 'fatal',
  message: '[IS-R-009]-If seller is icelandic and invoice contains supporting description EINDAGI invoice must have due date',
} as const satisfies SchematronRule;

function evaluateIsR009(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'IS') {
    return true;
  }
  const hasEindagi = Array.some(document.additionalDocumentReferences ?? [], ref => ref.documentDescription === 'EINDAGI');
  if (!hasEindagi) {
    return true;
  }
  return 'dueDate' in document && Boolean(document.dueDate);
}

export const validateIsR009 = schematronRule(rule, evaluateIsR009);
