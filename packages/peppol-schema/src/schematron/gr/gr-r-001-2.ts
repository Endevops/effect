import { Array, Option, String } from 'effect';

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

function evaluateGrR001_2(document: PeppolDocument): boolean {
  if (getSupplierCountry(document) !== 'GR' && getSupplierCountry(document) !== 'EL') {
    return true;
  }
  const segments = String.split('|')(document.id);
  const firstSegment = segments[0];
  if (!firstSegment || String.trim(firstSegment).length !== 9) {
    return false;
  }
  const supplierTin = Option.getOrUndefined(
    Option.map(
      Option.fromNullishOr(
        Option.getOrUndefined(
          Array.findFirst(
            document.accountingSupplierParty.party.partyTaxSchemes ?? [],
            scheme => String.toUpperCase(String.trim(scheme.taxSchemeId.id)) === 'VAT'
          )
        )?.companyId
      ),
      String.slice(2)
    )
  );
  const taxRepTin = Option.getOrUndefined(
    Option.map(Option.fromNullishOr(document.taxRepresentativeParty?.partyTaxScheme.companyId), String.slice(2))
  );
  const matchesTin = firstSegment === supplierTin || firstSegment === taxRepTin;
  return greekTinVerification(firstSegment) && matchesTin;
}

export const validateGrR001_2 = schematronRule(rule, evaluateGrR001_2);
