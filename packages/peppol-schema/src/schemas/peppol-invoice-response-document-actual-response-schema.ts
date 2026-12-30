import * as Schema from 'effect/Schema';

import { invoiceResponseCodeNeedsSchema } from '#/invoice-response-codes/invoice-response-code-needs-schema.ts';
import { invoiceResponseCodeNotNeedsSchema } from '#/invoice-response-codes/invoice-response-code-not-needs-schema.ts';
import { CBC_NAMESPACE, CAC_NAMESPACE } from '#/schemas/namespaces.ts';
import { PeppolInvoiceResponseDocumentActualResponseStatus } from '#/schemas/peppol-invoice-response-document-actual-response-status-schema.ts';
import { PeppolIsoDateString } from '#/schemas/peppol-iso-date-string.ts';

/**
 * @description Response codes that require a clarification in `cac:Status`: `UQ`, `RE` and `CA`.
 *
 * @example
 *   ```ts
 *   withStatusCodes; // Schema.Literals(['UQ', 'RE', 'CA'])
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseDocumentActualResponseWithStatus}
 */
export const withStatusCodes = /*@__PURE__*/ Schema.Literals(invoiceResponseCodeNeedsSchema).pipe(Schema.toStandardSchemaV1);

/**
 * @description Response codes that do not require a clarification in `cac:Status`: `AB`, `AP`, `IP` and `PD`.
 *
 * @example
 *   ```ts
 *   withoutStatusCodes; // Schema.Literals(['AB', 'AP', 'IP', 'PD'])
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseDocumentActualResponseWithoutStatus}
 */
export const withoutStatusCodes = /*@__PURE__*/ Schema.Literals(invoiceResponseCodeNotNeedsSchema).pipe(Schema.toStandardSchemaV1);

/**
 * @description Invoice response for statuses that do not require a clarification; the `cac:Status` group is optional.
 *
 * @example
 *   ```ts
 *   { responseCode: 'AP', effectiveDate: '2018-08-02' }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseDocumentActualResponse}
 */
export class PeppolInvoiceResponseDocumentActualResponseWithoutStatus extends Schema.Opaque<
  PeppolInvoiceResponseDocumentActualResponseWithoutStatus,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @summary A code stating the status of the invoice in the process.
     *
     * @name `cbc:ResponseCode`
     */
    responseCode: /*@__PURE__*/ withoutStatusCodes.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ResponseCode' })),
    /**
     * @description The date when the status became effective.
     *
     * @example
     *   `2018-08-02`;
     *
     * @summary Status date
     *
     * @name `cbc:EffectiveDate`
     */
    effectiveDate: /*@__PURE__*/ PeppolIsoDateString.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'EffectiveDate' }),
      Schema.optional
    ),
    /**
     * @description Clarification is mendatory when the status is UQ-`under query`,RE-`rejected` and `CA`-Conditionally accepted. Clarification may be
     * given as a code, a description or both. If both are used, they must indicate the same clarification.
     *
     * @summary Clarification information
     *
     * @name `cac:Status`
     */
    status: /*@__PURE__*/ Schema.Array(PeppolInvoiceResponseDocumentActualResponseStatus).pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'Status' }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description Invoice response for statuses that require a clarification; at least one `cac:Status` group is mandatory.
 *
 * @example
 *   ```ts
 *   { responseCode: 'RE', status: [{ statusReason: 'TAX reference not found' }] }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseDocumentActualResponse}
 */
export class PeppolInvoiceResponseDocumentActualResponseWithStatus extends Schema.Opaque<
  PeppolInvoiceResponseDocumentActualResponseWithStatus,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @remarks
     *   This is a rejection code that needs clarification in {@link status}
     *
     * @summary A code stating the status of the invoice in the process.
     *
     * @name `cbc:ResponseCode`
     */
    responseCode: /*@__PURE__*/ withStatusCodes.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ResponseCode' })),
    /**
     * @description The date when the status became effective.
     *
     * @example
     *   `2018-08-02`;
     *
     * @summary Status date
     *
     * @name `cbc:EffectiveDate`
     */
    effectiveDate: /*@__PURE__*/ PeppolIsoDateString.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'EffectiveDate' }),
      Schema.optional
    ),
    /**
     * @description Clarification is mendatory when the status is UQ-`under query`,RE-`rejected` and `CA`-Conditionally accepted. Clarification may be
     * given as a code, a description or both. If both are used, they must indicate the same clarification.
     *
     * @summary Clarification information
     *
     * @name `cac:Status`
     */
    status: /*@__PURE__*/ Schema.Array(PeppolInvoiceResponseDocumentActualResponseStatus)
      .check(/*@__PURE__*/ Schema.isMinLength(1))
      .pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'Status' })),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description Union of the invoice response variants selected by `cbc:ResponseCode`: one that requires a clarification and one that does not.
 *
 * @example
 *   ```ts
 *   { responseCode: 'AP', effectiveDate: '2018-08-02' }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseDocumentResponse}
 */
export class PeppolInvoiceResponseDocumentActualResponse extends Schema.Union(
  [PeppolInvoiceResponseDocumentActualResponseWithStatus, PeppolInvoiceResponseDocumentActualResponseWithoutStatus],
  { mode: 'oneOf' }
).pipe(Schema.toStandardSchemaV1) {}
