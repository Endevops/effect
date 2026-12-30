import * as Schema from 'effect/Schema';

import { MESSAGE_LEVEL_RESPONSE_PROFILE_ID } from '#/constants/message-level-response-profile-id.ts';
import { CAC_NAMESPACE, CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { PeppolIsoDateString } from '#/schemas/peppol-iso-date-string.ts';
import { PeppolMessageLevelResponseDocumentResponse } from '#/schemas/peppol-message-level-response-document-response-schema.ts';
import { PeppolMessageLevelResponseParty } from '#/schemas/peppol-message-level-response-party-schema.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { opaque } from '#/schemas/utils/opaque.ts';
import { PeppolXsdTime } from '#/schemas/utils/peppol-xsd-time-schema.ts';

/**
 * @description UBL `ApplicationResponse` message level response for PEPPOL BIS Billing 3.0 (profile `urn:fdc:peppol.eu:poacc:bis:mlr:3`).
 *
 * @example
 *   ```ts
 *   {
 *     customizationId: 'urn:fdc:peppol.eu:poacc:trns:mlr:3',
 *     profileId: 'urn:fdc:peppol.eu:poacc:bis:mlr:3',
 *     id: '23',
 *     issueDate: '2017-11-01',
 *     senderParty: {},
 *     receiverParty: {},
 *     documentResponse: { response: { responseCode: 'RE' }, documentReference: { id: 'EnvelopeID-12345' }, lineResponse: [] }
 *   }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponse}
 */
export class PeppolMessageLevelResponse extends opaque<PeppolMessageLevelResponse>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description Identifies the specification of content and rules that apply to the transaction.
     *
     * @default `urn:fdc:peppol.eu:poacc:trns:mlr:3`
     *
     * @summary Specification identification
     *
     * @name `cbc:CustomizationID`
     *
     * @cardinality 1..1
     */
    customizationId: /*@__PURE__*/ Schema.String.pipe(
      annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'CustomizationID' })
    ),
    /**
     * @description Identifies the BII profile or business process context in which the transaction appears.
     *
     * @remarks
     *   Fixed value to `urn:fdc:peppol.eu:poacc:bis:mlr:3`
     *
     * @default `urn:fdc:peppol.eu:poacc:bis:mlr:3`
     *
     * @summary Business process type identifier
     *
     * @name `cbc:ProfileID`
     */
    profileId: /*@__PURE__*/ Schema.Literal(MESSAGE_LEVEL_RESPONSE_PROFILE_ID).pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ProfileID' })
    ),
    /**
     * @description A transaction instance must contain an identifier. The identifier enables positive referencing the transaction instance for
     * various puropses including referencing between transactions that are part of the same process.
     *
     * @example
     *   23;
     *
     * @summary Response identifier
     *
     * @name cbc:ID
     */
    id: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'ID',
        pii: 'identifier',
        description:
          'A transaction instance must contain an identifier. The identifier enables positive referencing the transaction instance for various puropses including referencing between transactions that are part of the same process.',
        title: 'Response identifier',
        examples: ['23'],
      })
    ),
    /**
     * @description The date on which the transaction instance was issued.
     *
     * @example
     *   2017 - 11 - 01;
     *
     * @summary Response issue date
     *
     * @format `YYYY-MM-DD`
     *
     * @name cbc:IssueDate
     */
    issueDate: /*@__PURE__*/ PeppolIsoDateString.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'IssueDate',
        description: 'The date on which the transaction instance was issued.',
        title: 'Response issue date',
        examples: ['2017-11-01'],
      })
    ),
    /**
     * @description The time at which the transaction instance was issued.
     *
     * @example
     *   12:01:34
     *
     * @summary Response issue time
     *
     * @format `hh:mm:ss`
     *
     * @name cbc:IssueTime
     */
    issueTime: /*@__PURE__*/ PeppolXsdTime.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'IssueTime',
        description: 'The time at which the transaction instance was issued.',
        title: 'Response issue time',
        examples: ['12:01:34'],
      }),
      Schema.optional
    ),
    /**
     * @description The party sending an electronic message level response message back to the sending party of the business document.
     *
     * @summary Sender information
     */
    senderParty: PeppolMessageLevelResponseParty.pipe(Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'SenderParty' })),
    /**
     * @description The party, an electronic message level response was addressed to, and who is supposed to process the message level response. This
     * is the same party as the sender of the business document.
     *
     * @summary Receiver information
     */
    receiverParty: PeppolMessageLevelResponseParty.pipe(Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'ReceiverParty' })),
    /**
     * @description The document response is used to indicate the result of business document validation. The element
     * `cac:DocumentResponse/cac:Response/cbc:ResponseCode` MUST contain the overall result code.
     *
     * @summary Document response
     *
     * @name `cac:DocumentResponse`
     */
    documentResponse: /*@__PURE__*/ PeppolMessageLevelResponseDocumentResponse.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'DocumentResponse' })
    ),
  }).pipe(
    /*@__PURE__*/ Schema.annotate({
      xmlNamespace: 'urn:oasis:names:specification:ubl:schema:xsd:ApplicationResponse-2',
      xmlPrefix: 'ubl',
      xmlName: 'ApplicationResponse',
      description:
        'UBL `ApplicationResponse` message level response for PEPPOL BIS Billing 3.0 (profile `urn:fdc:peppol.eu:poacc:bis:mlr:3`). The document response is used to indicate the result of business document validation. The element `cac:DocumentResponse/cac:Response/cbc:ResponseCode` MUST contain the overall result code.',
      title: 'PEPPOL Message Level Response',
    }),
    Schema.toStandardSchemaV1
  )
) {}

/**
 * @description Type guard that returns `true` when a decoded value is a {@link PeppolMessageLevelResponse}.
 *
 * @example
 *   ```ts
 *   isPeppolMessageLevelResponse(doc); // true for an MLR ApplicationResponse
 *   ```;
 *
 * @see {@link PeppolDocumentSchema}
 */
export const isPeppolMessageLevelResponse = /*@__PURE__*/ Schema.is(PeppolMessageLevelResponse);
