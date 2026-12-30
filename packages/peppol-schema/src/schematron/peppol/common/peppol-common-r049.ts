import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { checkSEOrgnr } from '#/peppol-validations/check-se-orgnr.ts';
import { getIdentifiersWithSchemeId, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-COMMON-R049',
  level: 'fatal',
  message: 'Swedish organization number MUST be stated in the correct format.',
} as const satisfies SchematronRule;

const SCHEME_ID = '0007';

function evaluatePeppolCommonR049(document: PeppolDocument): boolean {
  const identifiers = Array.filter(getIdentifiersWithSchemeId(document), i => i.schemeId === SCHEME_ID);
  const passed = Array.every(identifiers, i => String.trim(i.id).length === 10 && Number.isFinite(Number(String.trim(i.id))) && checkSEOrgnr(i.id));
  return passed;
}

export const validatePeppolCommonR049 = schematronRule(rule, evaluatePeppolCommonR049);
