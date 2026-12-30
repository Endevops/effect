import * as Array from 'effect/Array';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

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
  return Option.fromNullishOr(vatCompanyId).pipe(
    Option.map(String.trim),
    Option.exists(trimmed => trimmed.length === 14)
  );
}

export const validateSeR001 = schematronRule(rule, evaluateSeR001);
