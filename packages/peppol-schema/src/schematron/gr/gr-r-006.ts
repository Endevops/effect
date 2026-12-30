import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { greekTinVerification } from '#/peppol-validations/greek-tin-verification.ts';
import { getCustomerCountry, getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'GR-R-006',
  level: 'fatal',
  message: 'Greek Suppliers must provide the VAT number of the buyer, if the buyer is Greek ',
} as const satisfies SchematronRule;

const isGreekCountry = (country: string): boolean => country === 'GR' || country === 'EL';

function evaluateGrR006(document: PeppolDocument): boolean {
  if (!isGreekCountry(getSupplierCountry(document)) || !isGreekCountry(getCustomerCountry(document))) {
    return true;
  }
  const vatSchemes = Array.filter(
    document.accountingCustomerParty.party.partyTaxSchemes ?? [],
    scheme => String.toUpperCase(String.trim(scheme.taxSchemeId.id)) === 'VAT'
  );
  if (vatSchemes.length !== 1) {
    return false;
  }
  const companyId = vatSchemes[0]?.companyId ?? '';
  return String.startsWith('EL')(companyId) && greekTinVerification(String.slice(2)(companyId));
}

export const validateGrR006 = schematronRule(rule, evaluateGrR006);
