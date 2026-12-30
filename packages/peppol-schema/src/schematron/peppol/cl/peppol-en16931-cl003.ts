import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getAllAllowanceCharges, schematronRule } from '#/schematron/helpers.ts';
import { chargeReasonCodesKeys } from '#/values/charge-reason-codes.generated.ts';

const chargeReasonCodesKeysSet: ReadonlySet<string> = /*@__PURE__*/ new Set(chargeReasonCodesKeys);

const rule = {
  id: 'PEPPOL-EN16931-CL003',
  level: 'fatal',
  message: 'Reason code MUST be according to UNCL 7161 D.16B.',
} as const satisfies SchematronRule;

function evaluatePeppolEn16931CL003(document: PeppolDocument): boolean {
  const charges = Array.filter(getAllAllowanceCharges(document), ac => Boolean(ac.chargeIndicator));
  const passed = Array.every(charges, ac => ac.reasonCode === undefined || chargeReasonCodesKeysSet.has(ac.reasonCode));
  return passed;
}

export const validatePeppolEn16931CL003 = schematronRule(rule, evaluatePeppolEn16931CL003);
