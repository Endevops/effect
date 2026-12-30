import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';

import { CBC_NAMESPACE, CAC_NAMESPACE } from '#/schemas/namespaces.ts';
import { PeppolDutyTaxFeeCategoryCode } from '#/schemas/values/duty-tax-fee-category-schema.ts';

/**
 * @description The tax scheme identifier for a tax category, defaulting to `VAT` when the element is absent.
 *
 * @example
 *   ```ts
 *   { id: 'VAT' }
 *   ```;
 *
 * @see {@link PeppolTaxCategory}
 */
export class PeppolTaxSchemeId extends Schema.Opaque<PeppolTaxSchemeId, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @name `cbc:ID`
     */
    id: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ Schema.withDecodingDefaultType(/*@__PURE__*/ Effect.succeed('VAT')),
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID', pii: 'financial' })
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description A group of business terms providing information about the VAT applicable for the goods and services invoiced on the Invoice line.
 *
 * @summary LINE VAT INFORMATION
 *
 * @name `cac:TaxCategory`
 */
export class PeppolTaxCategory extends Schema.Opaque<PeppolTaxCategory, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description The VAT category code for the invoiced item.
     *
     * @summary Invoiced item VAT category code
     *
     * @name `cbc:ID`
     */
    id: PeppolDutyTaxFeeCategoryCode.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID', pii: 'financial' })),
    /**
     * @description The VAT rate, represented as percentage that applies to the invoiced item.
     *
     * @summary Invoiced item VAT rate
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
    taxSchemeId: /*@__PURE__*/ PeppolTaxSchemeId.pipe(Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'TaxScheme' })),
  }).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'TaxCategory' }), Schema.toStandardSchemaV1)
) {}
