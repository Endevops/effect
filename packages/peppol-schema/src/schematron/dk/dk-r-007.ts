import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isDanishSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DK-R-007',
  level: 'fatal',
  message: 'For Danish suppliers PaymentMandate/ID and PayerFinancialAccount/ID are mandatory when payment means is 49',
} as const satisfies SchematronRule;

function evaluateDkR007(document: PeppolDocument): boolean {
  if (!isDanishSupplierAndCustomer(document)) {
    return true;
  }
  const passed = Array.every(document.paymentMeans ?? [], payment => {
    if (payment.paymentMeansCode.code !== '49') {
      return true;
    }
    const mandateId = payment.paymentMandate?.id;
    const payerAccountId = payment.paymentMandate?.payerFinancialAccountId?.id;
    return typeof mandateId === 'string' && String.trim(mandateId) !== '' && typeof payerAccountId === 'string' && String.trim(payerAccountId) !== '';
  });
  return passed;
}

export const validateDkR007 = schematronRule(rule, evaluateDkR007);
