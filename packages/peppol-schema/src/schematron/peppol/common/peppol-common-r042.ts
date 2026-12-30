import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getIdentifiersWithSchemeId, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-COMMON-R042',
  level: 'fatal',
  message: 'Danish organization number (CVR) MUST be stated in the correct format.',
} as const satisfies SchematronRule;

const SCHEME_ID = '0184';

function evaluatePeppolCommonR042(document: PeppolDocument): boolean {
  const identifiers = Array.filter(getIdentifiersWithSchemeId(document), i => i.schemeId === SCHEME_ID);
  const passed = Array.every(identifiers, i => {
    const value = i.id;
    const isDkPrefixed =
      value.length === 10 && String.startsWith('DK')(value) && String.replaceAll(/[0-9]/g, '')(String.slice(2)(value)).length === 0;
    const isDigitsOnly = value.length === 8 && String.replaceAll(/[0-9]/g, '')(value).length === 0;
    return isDkPrefixed || isDigitsOnly;
  });
  return passed;
}

export const validatePeppolCommonR042 = schematronRule(rule, evaluatePeppolCommonR042);
