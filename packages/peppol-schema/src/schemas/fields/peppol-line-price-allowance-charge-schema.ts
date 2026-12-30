import * as Schema from 'effect/Schema';

import { PeppolAmount } from '#/schemas/fields/peppol-amount-schema.ts';
import { CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';

/**
 * @description A price level allowance or charge applied to the item price, expressed as an amount and a charge indicator.
 *
 * @example
 *   ```ts
 *   { amount: { value: 200, currencyId: 'EUR' }, chargeIndicator: false }
 *   ```;
 *
 * @see {@link PeppolLinePriceAllowanceCharge}
 */
class PriceAllowanceCharge extends Schema.Opaque<PriceAllowanceCharge, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @name cbc:ChargeIndicator
     *
     * @value false
     */
    chargeIndicator: Schema.Boolean.pipe(annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ChargeIndicator' })),

    /**
     * @example
     *   200;
     *
     * @name cbc:Amount (+ @currencyID)
     */
    amount: /*@__PURE__*/ PeppolAmount.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'Amount',
        examples: [{ value: 200, currencyId: 'EUR' }],
      })
    ),
    /**
     * @example
     *   ```
     *  1000
     *  ```;
     *
     * @name cbc:BaseAmount (+ @currencyID)
     */
    baseAmount: /*@__PURE__*/ PeppolAmount.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'BaseAmount',
        examples: [{ value: 1000, currencyId: 'EUR' }],
      }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description A price level allowance on the item price. Only allowances are allowed at price level, so the charge indicator is fixed to false.
 *
 * @example
 *   ```ts
 *   { amount: { value: 200, currencyId: 'EUR' }, chargeIndicator: false }
 *   ```;
 *
 * @see {@link PeppolLinePrice}
 */
export class PeppolLinePriceAllowanceCharge extends Schema.Opaque<PeppolLinePriceAllowanceCharge, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ PriceAllowanceCharge.pipe(
    /*@__PURE__*/ Schema.fieldsAssign({
      chargeIndicator: /*@__PURE__*/ Schema.Literal(false).annotate({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'ChargeIndicator',
        message: "PEPPOL-EN16931-R044: Charge on price level is NOT allowed. Only value 'false' allowed.",
      }),
    }),
    Schema.toStandardSchemaV1
  )
) {}

export { PriceAllowanceCharge };
