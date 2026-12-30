import * as Array from 'effect/Array';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'SE-R-005',
  level: 'fatal',
  message: "For Swedish suppliers, when using Seller tax registration identifier, 'Godkänd för F-skatt' must be stated",
} as const satisfies SchematronRule;

function evaluateSeR005(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'SE') {
    return true;
  }
  const nonVatScheme = Option.getOrUndefined(
    Array.findFirst(document.accountingSupplierParty.party.partyTaxSchemes ?? [], scheme => String.toUpperCase(scheme.taxSchemeId.id) !== 'VAT')
  );
  if (nonVatScheme === undefined) {
    return true;
  }
  return String.toUpperCase(String.trim(nonVatScheme.companyId)) === 'GODKÄND FÖR F-SKATT';
}

export const validateSeR005 = schematronRule(rule, evaluateSeR005);
