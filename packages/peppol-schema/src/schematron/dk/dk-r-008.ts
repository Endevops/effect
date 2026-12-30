import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isDanishSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DK-R-008',
  level: 'fatal',
  message:
    'For Danish Suppliers PaymentID is mandatory and MUST start with 01#, 04# or 15# (kortartkode), and PayeeFinancialAccount/ID (Giro kontonummer) is mandatory and must be 7 or 8 numerical characters long, when payment means equals 50 (Giro)',
} as const satisfies SchematronRule;

function evaluateDkR008(document: PeppolDocument): boolean {
  if (!isDanishSupplierAndCustomer(document)) {
    return true;
  }
  const passed = Array.every(document.paymentMeans ?? [], payment => {
    if (payment.paymentMeansCode.code !== '50') {
      return true;
    }
    const paymentId = payment.paymentId;
    const giroAccountId = payment.payeeFinancialAccount?.id;
    const startsWithValidPrefix =
      paymentId !== undefined && paymentId.length > 0 ? Array.some(['01#', '04#', '15#'], prefix => String.startsWith(prefix)(paymentId)) : false;
    return startsWithValidPrefix && typeof giroAccountId === 'string' && /^[0-9]{7,8}$/.test(giroAccountId);
  });
  return passed;
}

export const validateDkR008 = schematronRule(rule, evaluateDkR008);
