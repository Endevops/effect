import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isDanishSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DK-R-006',
  level: 'fatal',
  message: 'For Danish suppliers bank account and registration account is mandatory if payment means is 31 or 42',
} as const satisfies SchematronRule;

const REQUIRED_CODES = /*@__PURE__*/ new Set(['31', '42']);

function evaluateDkR006(document: PeppolDocument): boolean {
  if (!isDanishSupplierAndCustomer(document)) {
    return true;
  }
  const passed = Array.every(document.paymentMeans ?? [], payment => {
    if (!REQUIRED_CODES.has(payment.paymentMeansCode.code)) {
      return true;
    }
    const accountId = payment.payeeFinancialAccount?.id;
    const branchId = payment.payeeFinancialAccount?.financialInstitutionBranch?.id;
    return typeof accountId === 'string' && String.trim(accountId) !== '' && typeof branchId === 'string' && String.trim(branchId) !== '';
  });
  return passed;
}

export const validateDkR006 = schematronRule(rule, evaluateDkR006);
