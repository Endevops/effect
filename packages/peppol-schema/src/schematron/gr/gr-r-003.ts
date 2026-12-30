import * as Array from 'effect/Array';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { greekTinVerification } from '#/peppol-validations/greek-tin-verification.ts';
import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'GR-R-003',
  level: 'fatal',
  message: "For the Greek Suppliers, the VAT must start with 'EL' and must be a valid TIN number",
} as const satisfies SchematronRule;

function evaluateGrR003(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'GR' && getSupplierCountry(document) !== 'EL') {
    return true;
  }
  const vatCompanyId = Option.getOrUndefined(
    Array.findFirst(
      document.accountingSupplierParty.party.partyTaxSchemes ?? [],
      scheme => String.toUpperCase(String.trim(scheme.taxSchemeId.id)) === 'VAT'
    )
  )?.companyId;
  if (vatCompanyId === undefined || vatCompanyId.length === 0) {
    return false;
  }
  return String.startsWith('EL')(vatCompanyId) && greekTinVerification(String.slice(2)(vatCompanyId));
}

export const validateGrR003 = schematronRule(rule, evaluateGrR003);
