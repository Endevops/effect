import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getIdentifiersWithSchemeId, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-COMMON-R052',
  level: 'warning',
  message: 'Danish chamber of commerce number (P) MUST be stated in the correct format.',
} as const satisfies SchematronRule;

const SCHEME_ID = '0096';

function evaluatePeppolCommonR052(document: PeppolDocument): boolean {
  const identifiers = Array.filter(getIdentifiersWithSchemeId(document), i => i.schemeId === SCHEME_ID);
  const passed = Array.every(identifiers, i => i.id.length === 10 && String.replaceAll(/[0-9]/g, '')(i.id).length === 0);
  return passed;
}

export const validatePeppolCommonR052 = schematronRule(rule, evaluatePeppolCommonR052);
