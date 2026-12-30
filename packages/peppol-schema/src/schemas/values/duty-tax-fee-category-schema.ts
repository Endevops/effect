import * as Schema from 'effect/Schema';

import { dutyTaxFeeCategoriesKeys } from '#/values/duty-tax-fee-categories.generated.ts';

/**
 * @description A duty, tax or fee category code from the PEPPOL subset of UNCL 5305 (VAT category code).
 *
 * @example
 *   ```ts
 *   'AE';
 *   ```;
 *
 * @validations
 * - BR-CL-17 / BR-CL-18: VAT category code MUST be a valid UNCL 5305 code.
 *
 * @see https://docs.peppol.eu/poacc/billing/3.0/codelist/UNCL5305/
 * @see {@link dutyTaxFeeCategoriesKeys}
 */
export const PeppolDutyTaxFeeCategoryCode = /*@__PURE__*/ Schema.Literals(dutyTaxFeeCategoriesKeys).pipe(
  /*@__PURE__*/ Schema.brand('PeppolDutyTaxFeeCategoryCode'),
  Schema.toStandardSchemaV1
);

/**
 * @description Decoded form of {@link PeppolDutyTaxFeeCategoryCode}.
 */
export type PeppolDutyTaxFeeCategoryCode = typeof PeppolDutyTaxFeeCategoryCode.Type;

/**
 * @description The encoded form of {@link PeppolDutyTaxFeeCategoryCode}, a string literal union.
 */
export type PeppolDutyTaxFeeCategoryCodeEncoded = typeof PeppolDutyTaxFeeCategoryCode.Encoded;
