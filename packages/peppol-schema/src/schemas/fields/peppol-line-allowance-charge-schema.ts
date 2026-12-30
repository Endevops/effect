import * as Schema from 'effect/Schema';

import { PeppolAmount } from '#/schemas/fields/peppol-amount-schema.ts';
import { CAC_NAMESPACE, CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { PeppolAllowanceChargeReasonCode } from '#/schemas/values/allowance-charge-reason-code-schema.ts';
import { PeppolChargeReasonCode } from '#/schemas/values/charge-reason-code-schema.ts';

/**
 * @description The fields an invoice-line allowance and charge share: reason, multiplier, amount and base amount. The two variants differ only in
 * their `chargeIndicator` literal and reason-code schema.
 */
const lineAllowanceChargeFields = {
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
    /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'MultiplierFactorNumeric', examples: [20] }),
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
 * @description An allowance applied to an Invoice line, marked by a `cbc:ChargeIndicator` of `false`. Adds an allowance reason code to the shared
 * line allowance and charge fields.
 *
 * @example
 *   ```ts
 *   { amount: { value: 200, currencyId: 'EUR' }, chargeIndicator: false, allowanceChargeReasonCode: '95' }
 *   ```;
 *
 * @see {@link PeppolLineAllowanceCharge}
 */
export class PeppolLineAllowance extends Schema.Opaque<PeppolLineAllowance, { readonly brand: unique symbol }>()(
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

    ...lineAllowanceChargeFields,
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description A charge applied to an Invoice line, marked by a `cbc:ChargeIndicator` of `true`. Adds a charge reason code to the shared line
 * allowance and charge fields.
 *
 * @example
 *   ```ts
 *   { amount: { value: 25, currencyId: 'EUR' }, chargeIndicator: true, allowanceChargeReasonCode: 'AA' }
 *   ```;
 *
 * @see {@link PeppolLineAllowanceCharge}
 */
export class PeppolLineCharge extends Schema.Opaque<PeppolLineCharge, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @name cbc:ChargeIndicator
     *
     * @value `true`
     */
    chargeIndicator: /*@__PURE__*/ Schema.Literal(true)
      .annotate({ message: "PEPPOL-EN16931-R043: Allowance/charge ChargeIndicator value MUST equal 'true' or 'false'" })
      .pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ChargeIndicator' })),

    /**
     * @name cbc:AllowanceChargeReasonCode
     */
    allowanceChargeReasonCode: /*@__PURE__*/ PeppolChargeReasonCode.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'AllowanceChargeReasonCode' }),
      Schema.optional
    ),

    ...lineAllowanceChargeFields,
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description An allowance or charge applied to an Invoice line, selected by the `cbc:ChargeIndicator` value: `false` selects an allowance, `true`
 * selects a charge.
 *
 * @example
 *   ```ts
 *   { amount: { value: 25, currencyId: 'EUR' }, chargeIndicator: true, allowanceChargeReasonCode: 'AA', allowanceChargeReason: 'Advertising' }
 *   ```;
 *
 * @see {@link PeppolLineAllowance}
 */
export const PeppolLineAllowanceCharge = /*@__PURE__*/ Schema.Union([PeppolLineAllowance, PeppolLineCharge]).pipe(
  /*@__PURE__*/ Schema.annotate({
    message: 'unable to decode line allowance charge',
    xmlNamespace: CAC_NAMESPACE,
    xmlPrefix: 'cac',
    xmlName: 'AllowanceCharge',
    description: 'A group of business terms providing information about allowances or charges applicable to the individual Invoice line.',
    title: 'Invoice line allowances or charges',
  }),
  Schema.toStandardSchemaV1
);

/**
 * @description Decoded form of {@link PeppolLineAllowanceCharge}: a line level allowance or charge.
 */
export type PeppolLineAllowanceCharge = typeof PeppolLineAllowanceCharge.Type;

/**
 * @description Encoded form of {@link PeppolLineAllowanceCharge} produced by the Effect Schema codec.
 *
 * @see {@link PeppolLineAllowanceCharge}
 */
export type PeppolLineAllowanceChargeEncoded = typeof PeppolLineAllowanceCharge.Encoded;
