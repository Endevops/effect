import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { checkCF } from '#/peppol-validations/check-cf.ts';
import { getIdentifiersWithSchemeId, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-COMMON-R045',
  level: 'warning',
  message: 'Tax Code (Codice Fiscale) must be stated in the correct format',
} as const satisfies SchematronRule;

const SCHEME_ID = '0210';

function evaluatePeppolCommonR045(document: PeppolDocument): boolean {
  const identifiers = Array.filter(getIdentifiersWithSchemeId(document), i => i.schemeId === SCHEME_ID);
  const passed = Array.every(identifiers, i => checkCF(i.id));
  return passed;
}

export const validatePeppolCommonR045 = schematronRule(rule, evaluatePeppolCommonR045);
