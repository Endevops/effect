import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getLines, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-EN16931-R111',
  level: 'fatal',
  message: 'End date of line period MUST be within invoice period.',
} as const satisfies SchematronRule;

function evaluatePeppolEn16931R111(document: PeppolDocument): boolean {
  const invoicePeriodEnd = document.invoicePeriod?.endDate;
  if (invoicePeriodEnd === undefined) {
    return true;
  }
  const passed = Array.every(getLines(document), line => {
    const lineEnd = line.invoicePeriod?.endDate;
    return lineEnd === undefined || lineEnd <= invoicePeriodEnd;
  });
  return passed;
}

export const validatePeppolEn16931R111 = schematronRule(rule, evaluatePeppolEn16931R111);
