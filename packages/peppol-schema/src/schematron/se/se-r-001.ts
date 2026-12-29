import { Array, Option, String } from 'effect';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'SE-R-001',
  level: 'fatal',
  message: 'For Swedish suppliers, Swedish VAT-numbers must consist of 14 characters.',
} as const satisfies SchematronRule;

function evaluateSeR001(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'SE') {
    return true;
  }
  const vatCompanyId = Option.getOrUndefined(
    Array.findFirst(document.accountingSupplierParty.party.partyTaxSchemes ?? [], scheme => scheme.taxSchemeId.id === 'VAT')
  )?.companyId;
  return Option.exists(Option.map(Option.fromNullishOr(vatCompanyId), String.trim), trimmed => trimmed.length === 14);
}

export const validateSeR001 = schematronRule(rule, evaluateSeR001);
