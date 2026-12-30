import * as Schema from 'effect/Schema';

import { CBC_NAMESPACE, CAC_NAMESPACE } from '#/schemas/namespaces.ts';
import { PeppolApplicationResponseTypeCode } from '#/schemas/values/application-response-type-code-schema.ts';

/**
 * @description Wraps `cac:Status` inside a line response: the coded reason for an issue found in the document.
 *
 * @example
 *   ```ts
 *   { statusReasonCode: 'SV' }
 *   ```;
 *
 * @see {@link PeppolDocumentResponseLineResponseContent}
 */
export class PeppolStatus extends Schema.Opaque<PeppolStatus, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description A codified version of the issue description that describes the nature of the issue. e.g. Syntax violation, business rule
     * violation, ...
     *
     * @summary Issue type coded
     *
     * @name `cbc:StatusReasonCode`
     */
    statusReasonCode: /*@__PURE__*/ Schema.Literals(['BV', 'BW', 'SV']).pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'StatusReasonCode' })
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description A response to a particular line in the business document: the line response code, a description of the issue and its coded status.
 *
 * @example
 *   ```ts
 *   { responseCode: 'RE', description: 'Validation gives error [CL-T77-R0002]', status: { statusReasonCode: 'SV' } }
 *   ```;
 *
 * @see {@link PeppolDocumentResponseLineResponse}
 */
export class PeppolDocumentResponseLineResponseContent extends Schema.Opaque<
  PeppolDocumentResponseLineResponseContent,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description An indicator stating whether the referenced message was cleared through validation and advanced to the next step in the process. A
     * negative response states that the document was not processed because of identified issues.
     *
     * @example
     *   `RE`;
     *
     * @summary Line response code
     *
     * @name `cbc:ResponseCode`
     */
    responseCode: PeppolApplicationResponseTypeCode.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ResponseCode' })),
    /**
     * @description The description of the issued identifier in the transaction document.
     *
     * @example
     *   `Validation gives error [CL-T77-R0002]- Tax categories MUST be coded using UN/ECE 5305 code list`;
     *
     * @summary Issue description
     *
     * @name `cbc:Description`
     */
    description: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'Description' })),
    /**
     * @name `cac:Status`
     */
    status: /*@__PURE__*/ PeppolStatus.pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'Status' })),
  }).pipe(Schema.toStandardSchemaV1)
) {}
