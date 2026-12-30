import * as Schema from 'effect/Schema';

import { PeppolAmount } from '#/schemas/fields/peppol-amount-schema.ts';
import { PeppolOrderLineReference } from '#/schemas/fields/peppol-base-line-schema.ts';
import { PeppolInvoiceLinePeriod } from '#/schemas/fields/peppol-invoice-line-period-schema.ts';
import { PeppolLineAllowanceCharge } from '#/schemas/fields/peppol-line-allowance-charge-schema.ts';
import { PeppolLineDocumentReference } from '#/schemas/fields/peppol-line-document-reference-schema.ts';
import { PeppolLineItem } from '#/schemas/fields/peppol-line-item-schema.ts';
import { PeppolLinePrice } from '#/schemas/fields/peppol-line-price-schema.ts';
import { CAC_NAMESPACE, CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { PeppolQuantityUnitCode } from '#/schemas/values/quantity-unit-codes-schema.ts';

export class PeppolInvoicedQuantity extends Schema.Opaque<PeppolInvoicedQuantity, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @name `#text (value)`
     */
    value: /*@__PURE__*/ Schema.Finite.pipe(/*@__PURE__*/ annotateMetadata({ xmlValue: true, examples: [10], pii: 'financial' })),
    /**
     * @description The unit of measure that applies to the invoiced quantity. Codes for unit of packaging from UNECE Recommendation No. 21 can be
     * used in accordance with the descriptions in the "Intro" section of UN/ECE Recommendation 20, Revision 11 (2015): The 2 character alphanumeric
     * code values in UNECE Recommendation 21 shall be used. To avoid duplication with existing code values in UNECE Recommendation No. 20, each code
     * value from UNECE Recommendation 21 shall be prefixed with an “X”, resulting in a 3 alphanumeric code when used as a unit of measure.
     *
     * @example
     *   `C62`;
     *
     * @summary Invoiced quantity unit of measure
     *
     * @see {@link quantityUnitCodes}
     */
    unitCode: /*@__PURE__*/ PeppolQuantityUnitCode.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlName: 'unitCode',
        pii: 'financial',
        xmlAttribute: true,
        description: 'The unit of measure that applies to the invoiced quantity.',
      })
    ),
  }).pipe(
    /*@__PURE__*/ annotateMetadata({
      xmlNamespace: CBC_NAMESPACE,
      xmlPrefix: 'cbc',
      xmlName: 'InvoicedQuantity',
      description: 'The quantity of items (goods or services) that is charged in the Invoice line.',
      title: 'Invoiced quantity',
      examples: [{ value: 100, unitCode: 'C62' }],
    })
  )
) {}

/**
 * @description A line of the Invoice, extending the common line fields with the invoiced quantity. Wraps the `cac:InvoiceLine` element.
 *
 * @summary Invoice line
 *
 * @name cac:InvoiceLine
 */
export class PeppolInvoiceLine extends Schema.Opaque<PeppolInvoiceLine, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description A unique identifier for the individual line within the Invoice.
     *
     * @example
     *   12;
     *
     * @summary Invoice line identifier
     *
     * @name cbc:ID
     *
     * @cardinality 1..1
     */
    id: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'ID',
        pii: 'identifier',
        description: 'A unique identifier for the individual line within the Invoice.',
        title: 'Invoice line identifier',
        examples: ['12'],
      })
    ),

    /**
     * @description A textual note that gives unstructured information that is relevant to the Invoice line.
     *
     * @example
     *   New article number 12345
     *
     * @summary Invoice line note
     *
     * @name cbc:Note
     *
     * @cardinality 0..1
     */
    note: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'Note',
        description: 'A textual note that gives unstructured information that is relevant to the Invoice line.',
        title: 'Invoice line note',
        examples: ['New article number 12345'],
      }),
      Schema.optional
    ),

    /**
     * @description The quantity of items (goods or services) that is charged in the Invoice line.
     *
     * @example
     *   { value: 100, unitCode: "C62" }
     *
     * @summary Invoiced quantity
     *
     * @name cbc:InvoicedQuantity (+ @unitCode)
     */
    invoicedQuantity: /*@__PURE__*/ PeppolInvoicedQuantity.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'InvoicedQuantity',
        description: 'The quantity of items (goods or services) that is charged in the Invoice line.',
        title: 'Invoiced quantity',
        examples: [{ value: 100, unitCode: 'C62' }],
      })
    ),

    /**
     * @description The total amount of the Invoice line. The amount is “net” without VAT, i.e. inclusive of line level allowances and charges as well
     * as other relevant taxes. Must be rounded to maximum 2 decimals.
     *
     * @example
     *   { value: 2145.0, currencyId: "EUR" }
     *
     * @summary Invoice line net amount
     *
     * @name cbc:LineExtensionAmount (+ @currencyID)
     *
     * @cardinality 1..1
     */
    lineExtensionAmount: /*@__PURE__*/ PeppolAmount.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'LineExtensionAmount',
        description:
          'The total amount of the Invoice line. The amount is “net” without VAT, i.e. inclusive of line level allowances and charges as well as other relevant taxes. Must be rounded to maximum 2 decimals.',
        title: 'Invoice line net amount',
        examples: [{ value: 2145.0, currencyId: 'EUR' }],
      })
    ),

    /**
     * @description A textual value that specifies where to book the relevant data into the Buyer's financial accounts.
     *
     * @example
     *   `1287:65464`;
     *
     * @summary Invoice line Buyer accounting reference
     *
     * @name cbc:AccountingCost
     *
     * @cardinality 0..1
     */
    accountingCost: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'AccountingCost',
        description: "A textual value that specifies where to book the relevant data into the Buyer's financial accounts.",
        title: 'Invoice line Buyer accounting reference',
        examples: ['1287:65464'],
      }),
      Schema.optional
    ),
    /**
     * @description A group of business terms providing information about the period relevant for the Invoice line.
     *
     * @summary Invoice line period
     *
     * @name cac:InvoicePeriod
     *
     * @cardinality 0..1
     */
    invoicePeriod: /*@__PURE__*/ PeppolInvoiceLinePeriod.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CAC_NAMESPACE,
        xmlPrefix: 'cac',
        xmlName: 'InvoicePeriod',
        description: 'A group of business terms providing information about the period relevant for the Invoice line.',
        title: 'Invoice line period',
      }),
      Schema.optional
    ),

    /**
     * @summary Order line reference
     *
     * @name cac:OrderLineReference
     *
     * @cardinality 0..1
     */
    orderLineReference: /*@__PURE__*/ PeppolOrderLineReference.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'OrderLineReference', title: 'Order line reference' }),
      Schema.optional
    ),

    /**
     * @summary Line object identifier
     *
     * @name cac:DocumentReference
     *
     * @cardinality 0..1
     */
    documentReference: /*@__PURE__*/ Schema.Array(PeppolLineDocumentReference).pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'DocumentReference', title: 'Line object identifier' }),
      Schema.optional
    ),

    /**
     * @description A group of business terms providing information about allowances or charges applicable to the individual Invoice line.
     *
     * @summary Invoice line allowances or charges
     *
     * @name cac:AllowanceCharge
     *
     * @cardinality 0..n
     */
    allowanceCharges: /*@__PURE__*/ Schema.Array(PeppolLineAllowanceCharge).pipe(
      /*@__PURE__*/ Schema.annotate({
        message: 'unable to decode line allowance charge',
        xmlNamespace: CAC_NAMESPACE,
        xmlPrefix: 'cac',
        xmlName: 'AllowanceCharge',
        description: 'A group of business terms providing information about allowances or charges applicable to the individual Invoice line.',
        title: 'Invoice line allowances or charges',
      }),
      Schema.optional
    ),

    /**
     * @description A group of business terms providing information about the goods and services invoiced.
     *
     * @summary Item information
     *
     * @name cac:Item
     *
     * @cardinality 1..1
     */
    item: /*@__PURE__*/ PeppolLineItem.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CAC_NAMESPACE,
        xmlPrefix: 'cac',
        xmlName: 'Item',
        description: 'A group of business terms providing information about the goods and services invoiced.',
        title: 'Item information',
      })
    ),

    /**
     * @description A group of business terms providing information about the price applied for the goods and services invoices on the Invoice line.
     *
     * @summary Price Details
     *
     * @name cac:Price
     *
     * @cardinality 1..1
     */
    price: /*@__PURE__*/ PeppolLinePrice.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CAC_NAMESPACE,
        xmlPrefix: 'cac',
        xmlName: 'Price',
        description:
          'A group of business terms providing information about the price applied for the goods and services invoices on the Invoice line.',
        title: 'Price Details',
      })
    ),
  }).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'InvoiceLine' }), Schema.toStandardSchemaV1)
) {}
/**
 * @description Encoded form of {@link PeppolInvoiceLine} produced by the Effect Schema codec. Fields mirror the decoded structure.
 *
 * @see {@link PeppolInvoiceLine}
 */
export interface PeppolInvoiceLineEncoded extends Schema.Codec.Encoded<typeof PeppolInvoiceLine> {}
