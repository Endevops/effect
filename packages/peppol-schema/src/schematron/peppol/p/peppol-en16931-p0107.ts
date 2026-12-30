import * as Array from 'effect/Array';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-EN16931-P0107',
  level: 'fatal',
  message: 'Tax Category AE MUST be used when exemption reason code is VATEX-EU-AE',
} as const satisfies SchematronRule;

function evaluatePeppolEn16931P0107(document: PeppolDocument): boolean {
  const taxCategories = Array.flatMap(document.taxTotals, total => Array.map(total.taxSubtotals ?? [], subtotal => subtotal.taxCategory));
  const passed = Array.every(
    taxCategories,
    category =>
      Option.fromNullishOr(category.taxExemptionReasonCode).pipe(Option.map(String.toUpperCase), Option.getOrUndefined) !== 'VATEX-EU-AE' ||
      category.id === 'AE'
  );
  return passed;
}

export const validatePeppolEn16931P0107 = schematronRule(rule, evaluatePeppolEn16931P0107);
