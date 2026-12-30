import * as Array from 'effect/Array';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { isValidMod11 } from '#/peppol-validations/is-valid-mod11.ts';
import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'NO-R-001',
  level: 'fatal',
  message:
    'For Norwegian suppliers, a VAT number MUST be the country code prefix NO followed by a valid Norwegian organization number (nine numbers) followed by the letters MVA.',
} as const satisfies SchematronRule;

function evaluateNoR001(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'NO') {
    return true;
  }
  const vatCompanyId = Option.getOrUndefined(
    Array.findFirst(document.accountingSupplierParty.party.partyTaxSchemes ?? [], scheme => scheme.taxSchemeId.id === 'VAT')
  )?.companyId;
  if (vatCompanyId === undefined || vatCompanyId.length === 0 || String.slice(0, 2)(vatCompanyId) !== 'NO') {
    return true;
  }
  const orgNumber = String.slice(2)(vatCompanyId);
  const passed = /^[0-9]{9}MVA$/.test(orgNumber) && isValidMod11(String.slice(0, 9)(orgNumber));
  return passed;
}

export const validateNoR001 = schematronRule(rule, evaluateNoR001);
