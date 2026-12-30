import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getLines, schematronRule } from '#/schematron/helpers.ts';

const rule = { id: 'PEPPOL-EN16931-R100', level: 'fatal', message: 'Only one invoiced object is allowed pr line' } as const satisfies SchematronRule;

function evaluatePeppolEn16931R100(document: PeppolDocument): boolean {
  const passed = Array.every(getLines(document), line => (line.documentReference?.length ?? 0) <= 1);
  return passed;
}

export const validatePeppolEn16931R100 = schematronRule(rule, evaluatePeppolEn16931R100);
