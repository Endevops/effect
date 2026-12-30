import * as Array from 'effect/Array';
import * as String from 'effect/String';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';

const rule = {
  id: 'CEN-EN16931-BR-61',
  level: 'fatal',
  message:
    'If the Payment means type code (BT-81) means SEPA credit transfer, Local credit transfer or Non-SEPA international credit transfer, the Payment account identifier (BT-84) shall be present.',
} as const satisfies SchematronRule;

function evaluateCenEn16931Br61(document: PeppolDocument): boolean {
  const passed = Array.every(
    document.paymentMeans ?? [],
    pm =>
      (pm.paymentMeansCode?.code !== '30' && pm.paymentMeansCode?.code !== '58') ||
      (typeof pm.payeeFinancialAccount?.id === 'string' && String.trim(pm.payeeFinancialAccount.id) !== '')
  );
  return passed;
}

export const validateCenEn16931Br61 = schematronRule(rule, evaluateCenEn16931Br61);
