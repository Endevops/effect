import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { getLines, schematronRule } from '#/schematron/helpers.ts';
import { currencyCodesKeys } from '#/values/currency-code.generated.ts';

const currencyCodesKeysSet: ReadonlySet<string> = /*@__PURE__*/ new Set(currencyCodesKeys);

const rule = {
  id: 'PEPPOL-EN16931-CL007',
  level: 'fatal',
  message: 'Currency code must be according to ISO 4217:2005',
} as const satisfies SchematronRule;

const isValidCurrency = (code: string): boolean => currencyCodesKeysSet.has(code);

const collectCurrencies = (document: PeppolDocument): Array<string> => {
  const total = document.legalMonetaryTotal;
  const optionalTotalCurrencies = Array.filter(
    [
      total.allowanceTotalAmount?.currencyId,
      total.chargeTotalAmount?.currencyId,
      total.prepaidAmount?.currencyId,
      total.payableRoundingAmount?.currencyId,
    ],
    (code): code is NonNullable<typeof code> => code !== undefined
  );

  return [
    document.documentCurrencyCode,
    ...(document.taxCurrencyCode !== undefined && document.taxCurrencyCode.length > 0 ? [document.taxCurrencyCode] : []),
    ...Array.flatMap(getLines(document), line => [line.lineExtensionAmount.currencyId, line.price.priceAmount.currencyId]),
    total.lineExtensionAmount.currencyId,
    total.taxExclusiveAmount.currencyId,
    total.taxInclusiveAmount.currencyId,
    total.payableAmount.currencyId,
    ...optionalTotalCurrencies,
    ...Array.flatMap(document.taxTotals, taxTotal => [
      taxTotal.taxAmount.currencyId,
      ...Array.flatMap(taxTotal.taxSubtotals ?? [], subtotal => [subtotal.taxAmount.currencyId, subtotal.taxableAmount.currencyId]),
    ]),
  ];
};

function evaluatePeppolEn16931CL007(document: PeppolDocument): boolean {
  return Array.every(collectCurrencies(document), isValidCurrency);
}

export const validatePeppolEn16931CL007 = schematronRule(rule, evaluatePeppolEn16931CL007);
