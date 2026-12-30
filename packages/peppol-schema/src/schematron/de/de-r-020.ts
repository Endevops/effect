import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isValidIBAN } from '#/peppol-validations/is-valid-iban.ts';
import { isGermanSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DE-R-020',
  level: 'warning',
  message:
    'The element "Debited account identifier" (BT-91) should contain a valid IBAN if code 59 SEPA is provided in "Payment means type code" (BT-81). ',
} as const satisfies SchematronRule;

function evaluateDeR020(document: PeppolDocument): boolean {
  if (!isGermanSupplierAndCustomer(document)) {
    return true;
  }
  const passed = Array.every(document.paymentMeans ?? [], payment => {
    if (payment.paymentMeansCode.code !== '59') {
      return true;
    }
    const debitedAccountId = payment.paymentMandate?.payerFinancialAccountId?.id;
    return debitedAccountId === undefined || isValidIBAN(debitedAccountId);
  });
  return passed;
}

export const validateDeR020 = schematronRule(rule, evaluateDeR020);
