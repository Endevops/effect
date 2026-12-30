import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'IS-R-007',
  level: 'fatal',
  message: '[IS-R-007]-If seller is icelandic and payment means code is 42 then a 12 digit account id must exist',
} as const satisfies SchematronRule;

function evaluateIsR007(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'IS') {
    return true;
  }
  const code42Payments = Array.filter(document.paymentMeans ?? [], payment => payment.paymentMeansCode.code === '42');
  if (code42Payments.length === 0) {
    return true;
  }
  const passed = Array.every(code42Payments, payment => {
    const accountId = payment.payeeFinancialAccount?.id;
    return typeof accountId === 'string' && String.trim(accountId).length === 12;
  });
  return passed;
}

export const validateIsR007 = schematronRule(rule, evaluateIsR007);
