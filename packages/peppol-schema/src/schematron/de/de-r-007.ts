import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isGermanSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DE-R-007',
  level: 'fatal',
  message: 'The element "Seller contact email address" (BT-43) shall be provided.',
} as const satisfies SchematronRule;

function evaluateDeR007(document: PeppolDocument): boolean {
  if (!isGermanSupplierAndCustomer(document)) {
    return true;
  }
  const email = document.accountingSupplierParty.party.contact?.electronicMail;
  return typeof email === 'string' && String.trim(email) !== '';
}

export const validateDeR007 = schematronRule(rule, evaluateDeR007);
