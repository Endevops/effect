import * as Schema from 'effect/Schema';

import { CBC_NAMESPACE, CAC_NAMESPACE } from '#/schemas/namespaces.ts';
import { PeppolInvoiceResponseStatusReasonCode } from '#/schemas/peppol-invoice-response-status-reason-code-schema.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';

/**
 * @description Wraps `cac:Condition` inside a status: a detail code and its optional value that further explains the clarification.
 *
 * @example
 *   ```ts
 *   { attributeId: 'BT-75', description: 'EU123456789' }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseDocumentActualResponseStatus}
 */
export class PeppolInvoiceResponseCondition extends Schema.Opaque<PeppolInvoiceResponseCondition, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description A code defining the type of the detail.
     *
     * @example
     *   `BT-75`;
     *
     * @summary Detail type code
     *
     * @name `cbc:AttributeID`
     */
    attributeId: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'AttributeID' })),
    /**
     * @description The value of the detail.
     *
     * @example
     *   `EU123456789`;
     *
     * @summary Detail value
     *
     * @name `cbc:Description`
     */
    description: Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'Description' }), Schema.optional),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description Wraps `cac:Status` inside an invoice response: an optional clarification code and description plus any condition details.
 *
 * @example
 *   ```ts
 *   { statusReasonCode: { value: 'REF', listId: 'OPStatusReason' }, statusReason: 'TAX reference not found' }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseDocumentActualResponse}
 */
export class PeppolInvoiceResponseDocumentActualResponseStatus extends Schema.Opaque<
  PeppolInvoiceResponseDocumentActualResponseStatus,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description A code defining a clarification given for the invoice status.
     *
     * @summary Clarification code
     *
     * @name `cbc:StatusReasonCode`
     */
    statusReasonCode: /*@__PURE__*/ PeppolInvoiceResponseStatusReasonCode.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'StatusReasonCode',
        description: 'A code defining a clarification given for the invoice status.',
        title: 'Clarification code',
      }),
      Schema.optional
    ),
    /**
     * @description The description of the clarification given for the invoice status.
     *
     * @example
     *   `TAX reference not found`;
     *
     * @summary Clarification description
     *
     * @name `cbc:StatusReason
     */
    statusReason: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'StatusReason',
        title: 'Clarification description',
        description: 'The description of the clarification given for the invoice status.',
        examples: ['TAX reference not found'],
      }),
      Schema.optional
    ),
    /**
     * @summary Condition
     *
     * @name `cac:Condition`
     */
    condition: /*@__PURE__*/ Schema.Array(PeppolInvoiceResponseCondition).pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'Condition', title: 'Condition' }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}
