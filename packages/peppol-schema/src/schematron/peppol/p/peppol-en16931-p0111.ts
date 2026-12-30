import * as Array from 'effect/Array';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'PEPPOL-EN16931-P0111',
  level: 'fatal',
  message: 'Tax Category E MUST be used when exemption reason code is VATEX-EU-J',
} as const satisfies SchematronRule;

function evaluatePeppolEn16931P0111(document: PeppolDocument): boolean {
  const taxCategories = Array.flatMap(document.taxTotals, total => Array.map(total.taxSubtotals ?? [], subtotal => subtotal.taxCategory));
  const passed = Array.every(
    taxCategories,
    category =>
      Option.fromNullishOr(category.taxExemptionReasonCode).pipe(Option.map(String.toUpperCase), Option.getOrUndefined) !== 'VATEX-EU-J' ||
      category.id === 'E'
  );
  return passed;
}

export const validatePeppolEn16931P0111 = schematronRule(rule, evaluatePeppolEn16931P0111);
