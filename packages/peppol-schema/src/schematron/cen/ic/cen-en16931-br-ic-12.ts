import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { hasVatBreakdownCode, schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-IC-12',
  level: 'fatal',
  message:
    'In an Invoice with a VAT breakdown (BG-23) where the VAT category code (BT-118) is "Intra-community supply" the Deliver to country code (BT-80) shall not be blank.',
} as const satisfies SchematronRule;

function evaluateCenEn16931BrIc12(document: PeppolDocument): boolean {
  const passed =
    !hasVatBreakdownCode(document, 'K') ||
    (typeof document.delivery?.deliveryLocation?.address?.countryCode.identificationCode === 'string' &&
      String.trim(document.delivery.deliveryLocation.address.countryCode.identificationCode) !== '');
  return passed;
}

export const validateCenEn16931BrIc12 = schematronRule(rule, evaluateCenEn16931BrIc12);
