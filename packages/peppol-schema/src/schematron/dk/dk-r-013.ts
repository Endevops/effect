import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isDanishSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DK-R-013',
  level: 'fatal',
  message:
    'For Danish Suppliers it is mandatory to use schemeID when PartyIdentification/ID is used for AccountingCustomerParty or AccountingSupplierParty',
} as const satisfies SchematronRule;

function evaluateDkR013(document: PeppolDocument): boolean {
  if (!isDanishSupplierAndCustomer(document)) {
    return true;
  }
  const parties = [document.accountingSupplierParty.party, document.accountingCustomerParty.party];
  const passed = Array.every(parties, party => {
    const id = party.partyIdentification?.id;
    return id?.id === undefined || id.id.length === 0 || (typeof id.schemeId === 'string' && String.trim(id.schemeId) !== '');
  });
  return passed;
}

export const validateDkR013 = schematronRule(rule, evaluateDkR013);
