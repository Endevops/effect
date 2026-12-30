import { Array } from 'effect';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getAllAllowanceCharges, schematronRule } from '#/schematron/helpers.ts';
import { allowanceChargeReasonCodesKeys } from '#/values/allowance-charge-reason-codes.generated.ts';

const rule = {
  id: 'PEPPOL-EN16931-CL002',
  level: 'fatal',
  message: 'Reason code MUST be according to subset of UNCL 5189 D.16B.',
} as const satisfies SchematronRule;

function evaluatePeppolEn16931CL002(document: PeppolDocument): boolean {
  const allowances = Array.filter(getAllAllowanceCharges(document), ac => ac.chargeIndicator !== true);
  const passed = Array.every(
    allowances,
    ac => ac.reasonCode === undefined || (allowanceChargeReasonCodesKeys as ReadonlyArray<string>).includes(ac.reasonCode)
  );
  return passed;
}

export const validatePeppolEn16931CL002 = schematronRule(rule, evaluatePeppolEn16931CL002);
