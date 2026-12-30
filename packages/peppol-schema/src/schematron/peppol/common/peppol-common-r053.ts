import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getIdentifiersWithSchemeId, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-COMMON-R053',
  level: 'warning',
  message: 'Danish ERSTORG number (SE) MUST be stated in the correct format.',
} as const satisfies SchematronRule;

const SCHEME_ID = '0198';

function evaluatePeppolCommonR053(document: PeppolDocument): boolean {
  const identifiers = Array.filter(getIdentifiersWithSchemeId(document), i => i.schemeId === SCHEME_ID);
  const passed = Array.every(
    identifiers,
    i => i.id.length === 10 && String.startsWith('DK')(i.id) && String.replaceAll(/[0-9]/g, '')(String.slice(2)(i.id)).length === 0
  );
  return passed;
}

export const validatePeppolCommonR053 = schematronRule(rule, evaluatePeppolCommonR053);
