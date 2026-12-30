import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'SE-R-011',
  level: 'warning',
  message:
    'For Swedish suppliers using Swedish Bankgiro or Plusgiro, the proper way to indicate this is to use Code 30 for PaymentMeans and FinancialInstitutionBranch ID with code SE:BANKGIRO or SE:PLUSGIRO',
} as const satisfies SchematronRule;

function evaluateSeR011(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'SE') {
    return true;
  }
  const passed = Array.every(document.paymentMeans ?? [], payment => {
    const code = payment.paymentMeansCode.code;
    return code !== '50' && code !== '56';
  });
  return passed;
}

export const validateSeR011 = schematronRule(rule, evaluateSeR011);
