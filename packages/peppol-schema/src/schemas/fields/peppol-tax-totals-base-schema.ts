import * as Schema from 'effect/Schema';

import { PeppolAmount } from '#/schemas/fields/peppol-amount-schema.ts';
import { PeppolTaxSubTotal } from '#/schemas/fields/peppol-tax-subtotal-schema.ts';
import { CBC_NAMESPACE, CAC_NAMESPACE } from '#/schemas/namespaces.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { opaque } from '#/schemas/utils/opaque.ts';

/**
 * @description The total tax amount for the document, with an optional breakdown into tax subtotals.
 *
 * @summary TAX TOTAL
 *
 * @name cac:TaxTotal (1..2)
 */
export class PeppolTaxTotal extends opaque<PeppolTaxTotal>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @example
     *   200;
     *
     * @name cbc:TaxAmount (+ @currencyID)
     */
    taxAmount: /*@__PURE__*/ PeppolAmount.pipe(
      annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'TaxAmount', examples: ['200'] })
    ),
    /**
     * @name cac:TaxSubtotal (0..n)
     */
    taxSubtotals: /*@__PURE__*/ Schema.Array(PeppolTaxSubTotal).pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'TaxSubtotal' }),
      Schema.optional
    ),
  }).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'TaxTotal' }), Schema.toStandardSchemaV1)
) {}
