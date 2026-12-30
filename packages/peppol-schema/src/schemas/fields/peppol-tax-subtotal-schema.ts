import * as Schema from 'effect/Schema';

import { PeppolAmount } from '#/schemas/fields/peppol-amount-schema.ts';
import { PeppolTaxSubTotalCategory } from '#/schemas/fields/peppol-tax-subtotal-category-schema.ts';
import { CBC_NAMESPACE, CAC_NAMESPACE } from '#/schemas/namespaces.ts';
import { opaque } from '#/schemas/utils/opaque.ts';

/**
 * @description A VAT breakdown line for a single tax category, giving the taxable amount and the tax amount.
 *
 * @summary VAT breakdown (TaxSubtotal)
 *
 * @name cac:TaxSubtotal
 */
export class PeppolTaxSubTotal extends opaque<PeppolTaxSubTotal>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description The taxable amount for the tax subtotal.
     *
     * @name `cbc:TaxableAmount (+ @currencyID)`
     */
    taxableAmount: /*@__PURE__*/ PeppolAmount.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'TaxableAmount' })),

    /**
     * @description The amount of tax for the tax subtotal.
     *
     * @name `cbc:TaxAmount (+ @currencyID)`
     */
    taxAmount: /*@__PURE__*/ PeppolAmount.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'TaxAmount' })),

    /**
     * @description The tax category associated with this tax subtotal.
     *
     * @name cac:TaxCategory
     */
    taxCategory: /*@__PURE__*/ PeppolTaxSubTotalCategory.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CAC_NAMESPACE,
        xmlPrefix: 'cac',
        xmlName: 'TaxCategory',
        description: 'The tax category associated with this tax subtotal.',
      })
    ),
  }).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'TaxSubtotal' }), Schema.toStandardSchemaV1)
) {}
