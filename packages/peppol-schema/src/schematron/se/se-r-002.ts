import * as Array from 'effect/Array';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'SE-R-002',
  level: 'fatal',
  message: 'For Swedish suppliers, the Swedish VAT-numbers must have the trailing 12 characters in numeric form',
} as const satisfies SchematronRule;

function evaluateSeR002(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'SE') {
    return true;
  }
  const vatCompanyId = Option.getOrUndefined(
    Array.findFirst(document.accountingSupplierParty.party.partyTaxSchemes ?? [], scheme => scheme.taxSchemeId.id === 'VAT')
  )?.companyId;
  return vatCompanyId !== undefined && /^\d{12}$/.test(String.slice(2)(vatCompanyId));
}

export const validateSeR002 = schematronRule(rule, evaluateSeR002);
