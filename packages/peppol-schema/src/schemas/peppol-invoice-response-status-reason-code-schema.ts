import * as Schema from 'effect/Schema';

import { PeppolOpStatusAction } from '#/schemas/values/op-status-action-schema.ts';
import { PeppolOpStatusReason } from '#/schemas/values/op-status-reason-schema.ts';

/**
 * @description Status clarification reason (`cbc:StatusReasonCode` with `@listId="OPStatusReason"`), a value from the OPStatusReason code list.
 *
 * @example
 *   ```ts
 *   { value: 'REF', listId: 'OPStatusReason' }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseStatusReasonCode}
 */
export class PeppolInvoiceResponseStatusReasonCodeReason extends Schema.Opaque<
  PeppolInvoiceResponseStatusReasonCodeReason,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    value: /*@__PURE__*/ PeppolOpStatusReason.pipe(/*@__PURE__*/ Schema.annotate({ xmlValue: true })),
    /**
     * @description List identifier for clarification.
     *
     * @summary List identifier
     *
     * @name `@listID`
     */
    listId: /*@__PURE__*/ Schema.Literal('OPStatusReason').pipe(
      Schema.annotate({ xmlAttribute: true, xmlName: 'listID', description: 'List identifier for clarification.', title: 'List identifier' })
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description Status clarification action (`cbc:StatusReasonCode` with `@listId="OPStatusAction"`), a value from the OPStatusAction code list.
 *
 * @example
 *   ```ts
 *   { value: 'PIN', listId: 'OPStatusAction' }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseStatusReasonCode}
 */
export class PeppolInvoiceResponseStatusReasonCodeAction extends Schema.Opaque<
  PeppolInvoiceResponseStatusReasonCodeAction,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    value: /*@__PURE__*/ PeppolOpStatusAction.pipe(/*@__PURE__*/ Schema.annotate({ xmlValue: true })),
    /**
     * @description List identifier for clarification.
     *
     * @summary List identifier
     *
     * @name `@listID`
     */
    listId: /*@__PURE__*/ Schema.Literal('OPStatusAction').pipe(
      Schema.annotate({ xmlAttribute: true, xmlName: 'listID', description: 'List identifier for clarification.', title: 'List identifier' })
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description Union of the accepted status clarification reasons and actions on an invoice response.
 *
 * @example
 *   ```ts
 *   { value: 'REF', listId: 'OPStatusReason' }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseDocumentActualResponseStatus}
 */
export const PeppolInvoiceResponseStatusReasonCode = /*@__PURE__*/ Schema.Union([
  PeppolInvoiceResponseStatusReasonCodeAction,
  PeppolInvoiceResponseStatusReasonCodeReason,
]).pipe(Schema.toStandardSchemaV1);

/**
 * @description Decoded form of {@link PeppolInvoiceResponseStatusReasonCode}: a status clarification reason or action.
 */
export type PeppolInvoiceResponseStatusReasonCode = typeof PeppolInvoiceResponseStatusReasonCode.Type;
