import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isGermanSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DE-R-022',
  level: 'fatal',
  message:
    'Attached documents provided with an invoice in "ADDITIONAL SUPPORTING DOCUMENTS" (BG-24) shall have a unique filename (non case-sensitive) within the element "Attached document" (BT-125).',
} as const satisfies SchematronRule;

function evaluateDeR022(document: PeppolDocument): boolean {
  if (!isGermanSupplierAndCustomer(document)) {
    return true;
  }
  const filenames = Array.map(
    Array.filter(
      Array.map(document.additionalDocumentReferences ?? [], ref => ref.attachment?.embeddedDocumentBinaryObject?.filename),
      (filename): filename is string => filename !== undefined
    ),
    filename => String.toLowerCase(filename)
  );
  return new Set(filenames).size === filenames.length;
}

export const validateDeR022 = schematronRule(rule, evaluateDeR022);
