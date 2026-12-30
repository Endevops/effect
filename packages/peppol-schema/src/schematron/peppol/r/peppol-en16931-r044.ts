import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getLines, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-EN16931-R044',
  level: 'fatal',
  message: "Charge on price level is NOT allowed. Only value 'false' allowed.",
} as const satisfies SchematronRule;

function evaluatePeppolEn16931R044(document: PeppolDocument): boolean {
  const passed = Array.every(getLines(document), line => line.price.allowanceCharge === undefined || !line.price.allowanceCharge.chargeIndicator);
  return passed;
}

export const validatePeppolEn16931R044 = schematronRule(rule, evaluatePeppolEn16931R044);
