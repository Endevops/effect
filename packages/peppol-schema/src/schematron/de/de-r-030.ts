import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isGermanSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DE-R-030',
  level: 'fatal',
  message: 'If the group "DIRECT DEBIT" (BG-19) is delivered, the element "Bank assigned creditor identifier" (BT-90) shall be provided.',
} as const satisfies SchematronRule;

function evaluateDeR030(document: PeppolDocument): boolean {
  if (!isGermanSupplierAndCustomer(document)) {
    return true;
  }
  const hasPaymentMandate = Array.some(document.paymentMeans ?? [], payment => Boolean(payment.paymentMandate));
  if (!hasPaymentMandate) {
    return true;
  }
  const hasSepaCreditorId =
    document.accountingSupplierParty.party.partyIdentification?.id?.schemeId === 'SEPA' ||
    document.payeeParty?.partyIdentification?.id?.schemeId === 'SEPA';
  return hasSepaCreditorId;
}

export const validateDeR030 = schematronRule(rule, evaluateDeR030);
