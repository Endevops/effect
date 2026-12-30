import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getAllAllowanceCharges, getLines, isGermanSupplierAndCustomer, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'DE-R-016',
  level: 'fatal',
  message:
    'If one of the VAT codes S, Z, E, AE, K, G, L, or M is used, an invoice shall contain at least one of the following elements: "Seller VAT identifier" (BT-31) or "Seller tax registration identifier" (BT-32) or "SELLER TAX REPRESENTATIVE PARTY" (BG-11).',
} as const satisfies SchematronRule;

const SUPPORTED_VAT_CODES = /*@__PURE__*/ new Set(['S', 'Z', 'E', 'AE', 'K', 'G', 'L', 'M']);

function evaluateDeR016(document: PeppolDocument): boolean {
  if (!isGermanSupplierAndCustomer(document)) {
    return true;
  }
  const lineCodes = Array.map(getLines(document), line => line.item.classifiedTaxCategory.id);
  const allowanceCodes = Array.filter(
    Array.map(getAllAllowanceCharges(document), ac => ac.taxCategoryId),
    (code): code is string => code !== undefined
  );
  const usesSupportedCode = Array.some([...lineCodes, ...allowanceCodes], code => SUPPORTED_VAT_CODES.has(code));
  if (!usesSupportedCode) {
    return true;
  }
  const hasTaxRepresentative = Boolean(document.taxRepresentativeParty);
  const hasSellerTaxId =
    Array.some(document.accountingSupplierParty.party.partyTaxSchemes ?? [], scheme => String.trim(scheme.companyId) !== '') ?? false;
  return hasTaxRepresentative || hasSellerTaxId;
}

export const validateDeR016 = schematronRule(rule, evaluateDeR016);
