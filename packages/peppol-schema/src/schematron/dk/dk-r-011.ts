import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isDanishSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DK-R-011',
  level: 'fatal',
  message:
    'For Danish Suppliers if the PaymentID is prefixed with 71# or 75# the 15-16 digits instruction Id must be added to the PaymentID eg. "71#1234567890123456" when payment Method equals 93 (FIK)',
} as const satisfies SchematronRule;

function evaluateDkR011(document: PeppolDocument): boolean {
  if (!isDanishSupplierAndCustomer(document)) {
    return true;
  }
  const passed = Array.every(document.paymentMeans ?? [], payment => {
    if (payment.paymentMeansCode.code !== '93' || payment.paymentId === undefined || payment.paymentId.length === 0) {
      return true;
    }
    const paymentId = payment.paymentId;
    if (String.startsWith('71#')(paymentId) || String.startsWith('75#')(paymentId)) {
      return paymentId.length === 18 || paymentId.length === 19;
    }
    return true;
  });
  return passed;
}

export const validateDkR011 = schematronRule(rule, evaluateDkR011);
