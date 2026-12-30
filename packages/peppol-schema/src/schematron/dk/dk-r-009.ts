import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isDanishSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DK-R-009',
  level: 'fatal',
  message:
    'For Danish Suppliers if the PaymentID is prefixed with 04# or 15# the 16 digits instruction Id must be added to the PaymentID eg. "04#1234567890123456" when Payment means equals 50 (Giro)',
} as const satisfies SchematronRule;

function evaluateDkR009(document: PeppolDocument): boolean {
  if (!isDanishSupplierAndCustomer(document)) {
    return true;
  }
  const passed = Array.every(document.paymentMeans ?? [], payment => {
    if (payment.paymentMeansCode.code !== '50' || payment.paymentId === undefined || payment.paymentId.length === 0) {
      return true;
    }
    const paymentId = payment.paymentId;
    if (String.startsWith('04#')(paymentId) || String.startsWith('15#')(paymentId)) {
      return paymentId.length === 19;
    }
    return true;
  });
  return passed;
}

export const validateDkR009 = schematronRule(rule, evaluateDkR009);
