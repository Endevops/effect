import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';

import { PeppolAmount } from '#/schemas/fields/peppol-amount-schema.ts';
import { PeppolTaxCategory } from '#/schemas/fields/peppol-tax-category-schema.ts';
import { CBC_NAMESPACE, CAC_NAMESPACE } from '#/schemas/namespaces.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { PeppolAllowanceChargeReasonCode } from '#/schemas/values/allowance-charge-reason-code-schema.ts';
import { PeppolChargeReasonCode } from '#/schemas/values/charge-reason-code-schema.ts';
import { PeppolDutyTaxFeeCategoryCode } from '#/schemas/values/duty-tax-fee-category-schema.ts';

/**
 * @description The identifier of the tax scheme that applies to a document level allowance or charge. Defaults to `VAT` when the value is absent.
 *
 * @example
 *   ```ts
 *   { id: 'VAT' }
 *   ```;
 *
 * @see {@link PeppolTaxCategory}
 */
export class PeppolTaxCategoryTaxSchemeId extends Schema.Opaque<PeppolTaxCategoryTaxSchemeId, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description Mandatory element. Use "VAT"
     *
     * @name `cbc:ID`
     */
    id: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ Schema.withDecodingDefaultType(/*@__PURE__*/ Effect.succeed('VAT')),
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID', pii: 'financial' })
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description Fields shared by document level allowances and charges: reason, multiplier, amount, base amount.
 */
const allowanceChargeSharedFields = {
  /**
   * @example
   *   Discount;
   *
   * @name cbc:AllowanceChargeReason
   */
  allowanceChargeReason: /*@__PURE__*/ Schema.String.pipe(
    /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'AllowanceChargeReason', examples: ['Discount'] }),
    Schema.optional
  ),

  /**
   * @example
   *   20;
   *
   * @name cbc:MultiplierFactorNumeric
   */
  multiplierFactorNumeric: /*@__PURE__*/ Schema.Finite.pipe(
    annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'MultiplierFactorNumeric', pii: 'financial', examples: [20] }),
    Schema.optional
  ),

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
};

/**
 * @description A document level allowance, marked by a `cbc:ChargeIndicator` of `false`. Adds an allowance reason code to the shared document level
 * allowance and charge fields.
 *
 * @example
 *   ```ts
 *   { amount: { value: 200, currencyId: 'EUR' }, chargeIndicator: false, allowanceChargeReasonCode: '95' }
 *   ```;
 *
 * @see {@link PeppolAllowanceCharge}
 */
export class PeppolAllowance extends Schema.Opaque<PeppolAllowance, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @name cbc:ChargeIndicator
     *
     * @value `false`
     */
    chargeIndicator: /*@__PURE__*/ Schema.Literal(false)
      .annotate({ message: "PEPPOL-EN16931-R043: Allowance/charge ChargeIndicator value MUST equal 'true' or 'false'" })
      .pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ChargeIndicator' })),

    /**
     * @name cbc:AllowanceChargeReasonCode
     */
    allowanceChargeReasonCode: /*@__PURE__*/ PeppolAllowanceChargeReasonCode.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'AllowanceChargeReasonCode' }),
      Schema.optional
    ),

    ...allowanceChargeSharedFields,

    /**
     * @summary TAX CATEGORY
     *
     * @name cac:TaxCategory
     */
    taxCategory: /*@__PURE__*/ PeppolTaxCategory.pipe(
      /*@__PURE__*/ Schema.fieldsAssign({
        /**
         * @default VAT
         *
         * @name `cac:TaxScheme`
         */
        taxSchemeId: PeppolTaxCategoryTaxSchemeId.pipe(Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'TaxScheme' })),
      }),
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'TaxCategory', title: 'TAX CATEGORY' })
    ),
  }).pipe(
    /*@__PURE__*/ Schema.annotate({
      xmlNamespace: CAC_NAMESPACE,
      xmlPrefix: 'cac',
      xmlName: 'AllowanceCharge',
      description:
        'A document level allowance, marked by a `cbc:ChargeIndicator` of `false`. Adds an allowance reason code to the shared document level allowance and charge fields.',
    }),
    Schema.toStandardSchemaV1
  )
) {}

/**
 * @description A document level charge, marked by a `cbc:ChargeIndicator` of `true`. Adds a charge reason code to the shared document level allowance
 * and charge fields.
 *
 * @example
 *   ```ts
 *   { amount: { value: 25, currencyId: 'EUR' }, chargeIndicator: true, allowanceChargeReasonCode: 'AA' }
 *   ```;
 *
 * @see {@link PeppolAllowanceCharge}
 */
export class PeppolCharge extends Schema.Opaque<PeppolCharge, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @name cbc:ChargeIndicator
     *
     * @value `true`
     */
    chargeIndicator: /*@__PURE__*/ Schema.Literal(true)
      .annotate({ message: "PEPPOL-EN16931-R043: Allowance/charge ChargeIndicator value MUST equal 'true' or 'false'" })
      .pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ChargeIndicator' }), Schema.optional),

    /**
     * @name cbc:AllowanceChargeReasonCode
     */
    allowanceChargeReasonCode: /*@__PURE__*/ PeppolChargeReasonCode.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'AllowanceChargeReasonCode' }),
      Schema.optional
    ),

    ...allowanceChargeSharedFields,

    /**
     * @summary TAX CATEGORY
     *
     * @name cac:TaxCategory
     */
    taxCategory: /*@__PURE__*/ PeppolTaxCategory.pipe(
      /*@__PURE__*/ Schema.fieldsAssign({
        /**
         * @description A coded identification of what VAT category applies to the document level allowance or charge.
         *
         * @summary Document level allowance or charge VAT category code
         *
         * @name `cbc:ID`
         */
        id: PeppolDutyTaxFeeCategoryCode.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID', pii: 'financial' })),
        /**
         * @description The VAT rate, represented as percentage that applies to the document level allowance or charge.
         *
         * @summary Document level allowance or charge VAT rate
         *
         * @name `cbc:Percent`
         */
        percent: /*@__PURE__*/ Schema.Finite.pipe(
          /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'Percent', pii: 'financial' }),
          Schema.optional
        ),
        /**
         * @default VAT
         *
         * @name `cac:TaxScheme`
         */
        taxSchemeId: PeppolTaxCategoryTaxSchemeId.pipe(Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'TaxScheme' })),
      }),
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'TaxCategory', title: 'TAX CATEGORY' }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description A document level allowance or charge, selected by the `cbc:ChargeIndicator` value: `false` selects an allowance, `true` selects a
 * charge.
 *
 * @summary Allowance/Charge
 *
 * @name cac:AllowanceCharge
 */
export const PeppolAllowanceCharge = /*@__PURE__*/ Schema.Union([PeppolAllowance, PeppolCharge], { mode: 'oneOf' }).pipe(
  /*@__PURE__*/ Schema.annotate({ message: 'unable to decode allowance charge' }),
  Schema.toStandardSchemaV1
);

/**
 * @description Decoded form of {@link PeppolAllowanceCharge}: a document level allowance or charge.
 */
export type PeppolAllowanceCharge = typeof PeppolAllowanceCharge.Type;

/**
 * @description Encoded form of {@link PeppolAllowanceCharge} produced by the Effect Schema codec.
 *
 * @see {@link PeppolAllowanceCharge}
 */
export type PeppolAllowanceChargeEncoded = typeof PeppolAllowanceCharge.Encoded;
