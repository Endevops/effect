import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'GR-S-011',
  level: 'warning',
  message: 'Greek suppliers must provide their Seller Tax Registration Number, prefixed by the country code',
} as const satisfies SchematronRule;

function evaluateGrS011(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'GR' && getSupplierCountry(document) !== 'EL') {
    return true;
  }
  const vatSchemes = Array.filter(
    document.accountingSupplierParty.party.partyTaxSchemes ?? [],
    scheme => String.toUpperCase(String.trim(scheme.taxSchemeId.id)) === 'VAT'
  );
  if (vatSchemes.length !== 1) {
    return false;
  }
  const companyId = vatSchemes[0]?.companyId ?? '';
  return String.startsWith('EL')(companyId);
}

export const validateGrS011 = schematronRule(rule, evaluateGrS011);
