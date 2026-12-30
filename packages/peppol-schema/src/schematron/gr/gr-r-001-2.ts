import * as Array from 'effect/Array';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { greekTinVerification } from '#/peppol-validations/greek-tin-verification.ts';
import { getSupplierCountry, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'GR-R-001-2',
  level: 'fatal',
  message:
    "When the Supplier is Greek, the Invoice Id first segment must be a valid TIN Number and match either the Supplier's or the Tax Representative's Tin Number",
} as const satisfies SchematronRule;

function supplierVatTin(document: PeppolDocument): Option.Option<string> {
  return Option.fromNullishOr(
    Option.getOrUndefined(
      Array.findFirst(
        document.accountingSupplierParty.party.partyTaxSchemes ?? [],
        scheme => String.toUpperCase(String.trim(scheme.taxSchemeId.id)) === 'VAT'
      )
    )?.companyId
  ).pipe(Option.map(String.slice(2)));
}

function evaluateGrR001_2(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'GR' && getSupplierCountry(document) !== 'EL') {
    return true;
  }
  const segments = String.split('|')(document.id);
  const firstSegment = segments[0];
  if (firstSegment.length === 0 || String.trim(firstSegment).length !== 9) {
    return false;
  }
  const supplierTin = Option.getOrUndefined(supplierVatTin(document));
  const taxRepTin = Option.fromNullishOr(document.taxRepresentativeParty?.partyTaxScheme.companyId).pipe(
    Option.map(String.slice(2)),
    Option.getOrUndefined
  );
  const matchesTin = firstSegment === supplierTin || firstSegment === taxRepTin;
  return greekTinVerification(firstSegment) && matchesTin;
}

export const validateGrR001_2 = schematronRule(rule, evaluateGrR001_2);
