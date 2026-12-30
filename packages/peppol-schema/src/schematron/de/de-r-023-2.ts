import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isGermanSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DE-R-023-2',
  level: 'fatal',
  message: 'If "Payment means type code" (BT-81) contains a code for credit transfer (30, 58), BG-18 and BG-19 shall not be provided.',
} as const satisfies SchematronRule;

const CREDIT_TRANSFER_CODES = /*@__PURE__*/ new Set(['30', '58']);

function evaluateDeR023_2(document: PeppolDocument): boolean {
  if (!isGermanSupplierAndCustomer(document)) {
    return true;
  }
  const passed = Array.every(document.paymentMeans ?? [], payment => {
    if (!CREDIT_TRANSFER_CODES.has(payment.paymentMeansCode.code)) {
      return true;
    }
    return payment.cardAccount === undefined && payment.paymentMandate === undefined;
  });
  return passed;
}

export const validateDeR023_2 = schematronRule(rule, evaluateDeR023_2);
