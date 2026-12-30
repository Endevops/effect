import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'IS-R-010',
  level: 'fatal',
  message: '[IS-R-010]-If seller is icelandic and invoice contains supporting description EINDAGI the id date must be same or later than due date',
} as const satisfies SchematronRule;

function evaluateIsR010(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'IS') {
    return true;
  }
  const eindagiReferences = Array.filter(document.additionalDocumentReferences ?? [], ref => ref.documentDescription === 'EINDAGI');
  if (eindagiReferences.length === 0) {
    return true;
  }
  if (!('dueDate' in document)) {
    return false;
  }
  const dueDate = document.dueDate;
  if (dueDate === undefined) {
    return false;
  }
  const passed = Array.every(eindagiReferences, ref => {
    const id = ref.id.id;
    return id >= String(dueDate);
  });
  return passed;
}

export const validateIsR010 = schematronRule(rule, evaluateIsR010);
