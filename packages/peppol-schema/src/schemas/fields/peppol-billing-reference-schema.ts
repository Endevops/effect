import * as DateTime from 'effect/DateTime';
import * as Schema from 'effect/Schema';

import { CBC_NAMESPACE, CAC_NAMESPACE } from '#/schemas/namespaces.ts';
import { PeppolIsoDateString } from '#/schemas/peppol-iso-date-string.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';

/**
 * @description A reference to an Invoice that was previously sent by the Seller, carrying the preceding invoice number and, when the number is not
 * unique, its issue date. Wraps the `cac:InvoiceDocumentReference` element.
 *
 * @example
 *   ```ts
 *   { id: 'inv123', issueDate: '2017-09-15' }
 *   ```;
 *
 * @see {@link PeppolBillingReference}
 */
export class PeppolInvoiceDocumentReference extends Schema.Opaque<PeppolInvoiceDocumentReference, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description The identification of an Invoice that was previously sent by the seller.
     *
     * @example
     *   `inv123`;
     *
     * @summary Preceding invoice number
     *
     * @name `cbc:ID`
     */
    id: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'ID',
        pii: 'identifier',
        description: 'The identification of an Invoice that was previously sent by the seller.',
        examples: ['inv123'],
        title: 'Preceding invoice number',
      })
    ),
    /**
     * @description The date when the preceding invoice was issued. Shall be provided in case the preceding invoice identifier is not unique.
     *
     * @example
     *   `2017-09-15`;
     *
     * @summary Preceding invoice issue date
     *
     * @format `YYYY-MM-DD`
     *
     * @name `cbc:IssueDate`
     */
    issueDate: /*@__PURE__*/ PeppolIsoDateString.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'IssueDate',
        description: 'The date when the preceding invoice was issued. Shall be provided in case the preceding invoice identifier is not unique.',
        examples: [/*@__PURE__*/ DateTime.makeUnsafe('2017-09-15')],
        title: 'Preceding invoice issue date',
      }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description A reference to a preceding Invoice, used when the Invoice corrects or replaces an earlier one. Wraps the `cac:BillingReference`
 * element.
 *
 * @summary PRECEDING INVOICE REFERENCE (0..n)
 *
 * @name cac:BillingReference
 */
export class PeppolBillingReference extends Schema.Opaque<PeppolBillingReference, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @example
     *   inv123;
     *
     * @summary INVOICE DOCUMENT REFERENCE
     *
     * @name `cac:InvoiceDocumentReference`
     */
    invoiceDocumentReference: /*@__PURE__*/ PeppolInvoiceDocumentReference.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'InvoiceDocumentReference' })
    ),
  }).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'BillingReference' }), Schema.toStandardSchemaV1)
) {}
