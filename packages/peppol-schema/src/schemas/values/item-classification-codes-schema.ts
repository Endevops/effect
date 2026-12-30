import * as Schema from 'effect/Schema';

import { itemClassificationCodesKeys } from '#/values/item-classification-code.generated.ts';

/**
 * @description An item classification code from the PEPPOL subset of UNCL 7143.
 *
 * @example
 *   ```ts
 *   'AA';
 *   ```;
 *
 * @validations
 * - BR-CL-13: Item classification scheme MUST be a valid UNTDID 7143 code.
 *
 * @see https://docs.peppol.eu/poacc/billing/3.0/codelist/UNCL7143/
 * @see {@link itemClassificationCodesKeys}
 */
export const PeppolItemClassificationCode = /*@__PURE__*/ Schema.Literals(itemClassificationCodesKeys).pipe(
  /*@__PURE__*/ Schema.brand('PeppolItemClassificationCode'),
  Schema.toStandardSchemaV1
);

/**
 * @description Decoded form of {@link PeppolItemClassificationCode}.
 */
export type PeppolItemClassificationCode = typeof PeppolItemClassificationCode.Type;
