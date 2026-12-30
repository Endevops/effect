import * as Schema from 'effect/Schema';
import * as Struct from 'effect/Struct';

import { INVOICE_RESPONSE_PROFILE_ID } from '#/constants/invoice-response-profile-id.ts';
import { PeppolContact } from '#/schemas/fields/peppol-contact-schema.ts';
import { PeppolIdentifier } from '#/schemas/fields/peppol-identifier-schema.ts';
import { PeppolPartyLegalEntity } from '#/schemas/fields/peppol-party-legal-entity-schema.ts';
import { CAC_NAMESPACE, CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { PeppolInvoiceResponseDocumentActualResponse } from '#/schemas/peppol-invoice-response-document-actual-response-schema.ts';
import { PeppolIsoDateString } from '#/schemas/peppol-iso-date-string.ts';
import { PeppolMessageLevelResponseParty } from '#/schemas/peppol-message-level-response-party-schema.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { PeppolXsdTime } from '#/schemas/utils/peppol-xsd-time-schema.ts';
import { StringIdentifierSchema } from '#/schemas/utils/string-identifier-schema.ts';
import { PeppolDocumentTypeCode } from '#/schemas/values/peppol-document-type-code-schema.ts';

/**
 * @description Wraps `cac:PartyName` for the seller or buyer on an invoice response: the party's legal or trading name.
 *
 * @example
 *   ```ts
 *   { name: 'Seller Business Name AS' }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseDocumentResponseParty}
 */
export class PeppolInvoiceResponseDocumentResponsePartyName extends Schema.Opaque<
  PeppolInvoiceResponseDocumentResponsePartyName,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description - The party that issued the reference invoice
     * - The party who the referenced invoice is issued.
     *
     * @summary Seller/Buyer party name
     *
     * @name `cbc:Name`
     */
    name: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'Name', pii: 'identifier' })),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description Party used for the sender and receiver of an invoice response. Extends {@link PeppolMessageLevelResponseParty}.
 *
 * @example
 *   ```ts
 *   { partyLegalEntity: { registrationName: 'Seller Business Name AS' } }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponse}
 */
export class PeppolInvoiceResponseParty extends Schema.Opaque<PeppolInvoiceResponseParty, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ PeppolMessageLevelResponseParty.pipe(
    /*@__PURE__*/ Schema.fieldsAssign({
      /**
       * @summary Party partyIdentification
       */
      partyIdentification: /*@__PURE__*/ Schema.Struct({
        id: /*@__PURE__*/ StringIdentifierSchema(
          /*@__PURE__*/ PeppolIdentifier.pipe(
            /*@__PURE__*/ Schema.fieldsAssign({
              id: /*@__PURE__*/ Schema.String.pipe(/*@__PURE__*/ Schema.annotate({ xmlValue: true, pii: 'identifier' })),
              schemeId: Schema.String.pipe(Schema.annotate({ xmlName: 'schemeID', xmlAttribute: true, pii: 'identifier' }), Schema.optional),
            })
          )
        ).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID' })),
      }).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'PartyIdentification' }), Schema.optional),
      partyLegalEntity: /*@__PURE__*/ PeppolPartyLegalEntity.mapFields(/*@__PURE__*/ Struct.pick(['registrationName'])).pipe(
        /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'PartyLegalEntity' })
      ),
    }),
    Schema.toStandardSchemaV1
  )
) {}

/**
 * @description Sender party of an invoice response. Extends {@link PeppolInvoiceResponseParty} with optional `cac:Contact` details.
 *
 * @example
 *   ```ts
 *   { partyLegalEntity: { registrationName: 'Seller Business Name AS' } }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponse}
 */
export class PeppolInvoiceResponseSenderParty extends Schema.Opaque<PeppolInvoiceResponseSenderParty, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ PeppolInvoiceResponseParty.pipe(
    /*@__PURE__*/ Schema.fieldsAssign({
      /**
       * @summary Contact information
       *
       * @name `cac:Contact`
       */
      contact: PeppolContact.pipe(Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'Contact' }), Schema.optional),
    }),
    Schema.toStandardSchemaV1
  )
) {}

/**
 * @description Party schema used under `cac:DocumentReference/(cac:IssuerParty|cac:RecipientParty)`
 */
export class PeppolInvoiceResponseDocumentResponseParty extends Schema.Opaque<
  PeppolInvoiceResponseDocumentResponseParty,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @summary Party partyIdentification
     */
    partyIdentification: /*@__PURE__*/ Schema.Struct({
      id: /*@__PURE__*/ StringIdentifierSchema(
        /*@__PURE__*/ PeppolIdentifier.pipe(
          /*@__PURE__*/ Schema.fieldsAssign({
            id: /*@__PURE__*/ Schema.String.pipe(/*@__PURE__*/ Schema.annotate({ xmlValue: true, pii: 'identifier' })),
            schemeId: Schema.String.pipe(Schema.annotate({ xmlName: 'schemeID', xmlAttribute: true, pii: 'identifier' }), Schema.optional),
          })
        )
      ).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID' })),
    }).pipe(/*@__PURE__*/ annotateMetadata({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'PartyIdentification' }), Schema.optional),
    /**
     * @example
     *   Seller Business Name AS
     *
     * @name cac:PartyName
     */
    partyName: /*@__PURE__*/ PeppolInvoiceResponseDocumentResponsePartyName.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'PartyName', examples: ['Seller Business Name AS'] })
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description Wraps `cac:DocumentReference` inside an invoice response: identifies the invoice the status applies to.
 *
 * @example
 *   ```ts
 *   { id: 'inv-99876', issueDate: '2018-08-01', documentTypeCode: '380' }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponseDocumentResponse}
 */
export class PeppolInvoiceResponseDocumentReference extends Schema.Opaque<
  PeppolInvoiceResponseDocumentReference,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description An identifier for the invoice that the status applies to. The invoice identifier must be of the main invoice number that appears
     * in the invoice itself.
     *
     * @example
     *   `inv-99876`;
     *
     * @summary Invoice identifier
     *
     * @name `cbc:ID`
     */
    id: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID', pii: 'identifier' })),
    /**
     * @description The date on which the referenced invoice was issued.
     *
     * @example
     *   `2018-08-01`;
     *
     * @summary Invoice issue date
     *
     * @name `cbc:IssueDate`
     */
    issueDate: PeppolIsoDateString.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'IssueDate' }), Schema.optional),
    /**
     * @example
     *   `380`;
     *
     * @summary Identifier type code
     */
    documentTypeCode: PeppolDocumentTypeCode.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'DocumentTypeCode' })),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description Wraps `cac:DocumentResponse` inside an invoice response: the response, the referenced invoice and optional parties.
 *
 * @example
 *   ```ts
 *   { response: { responseCode: 'AP', effectiveDate: '2018-08-02' }, documentReference: { id: 'inv-99876', documentTypeCode: '380' } }
 *   ```;
 *
 * @see {@link PeppolInvoiceResponse}
 */
export class PeppolInvoiceResponseDocumentResponse extends Schema.Opaque<PeppolInvoiceResponseDocumentResponse, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @summary Response information
     *
     * @name `cac:Response`
     *
     * @cardinality (1..1)
     */
    response: /*@__PURE__*/ PeppolInvoiceResponseDocumentActualResponse.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'Response' })
    ),
    /**
     * @summary Document reference
     *
     * @name `cac:DocumentReference`
     */
    documentReference: /*@__PURE__*/ PeppolInvoiceResponseDocumentReference.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'DocumentReference' })
    ),
    /**
     * @summary Seller party information
     *
     * @name `cac:IssuerParty`
     */
    issuerParty: /*@__PURE__*/ PeppolInvoiceResponseDocumentResponseParty.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'IssuerParty' }),
      Schema.optional
    ),
    /**
     * @summary Buyer party information
     *
     * @name `cac:RecipientParty`
     */
    recipientParty: /*@__PURE__*/ PeppolInvoiceResponseDocumentResponseParty.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'RecipientParty' }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description The invoice response is a descendant of the message level response with more fields. Effect port of `invoiceResponseSchema`
 * (`z.extend(messageLevelResponse, ...)` → `messageLevelResponse.pipe(Schema.fieldsAssign(...))`), overriding `profileId` with
 * `Schema.Literal(INVOICE_RESPONSE_PROFILE_ID)` plus sender/receiver/documentResponse.
 */
export class PeppolInvoiceResponse extends Schema.Opaque<PeppolInvoiceResponse, { readonly brand: unique symbol }>()(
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
    profileId: /*@__PURE__*/ Schema.Literal(INVOICE_RESPONSE_PROFILE_ID).pipe(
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
     * @description General comments or instructions that are revelant to the response as a whole.
     *
     * @example
     *   `Please refere to previous email exchange regarding this invoice.`;
     *
     * @summary Invoice response note
     */
    note: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'Note' }), Schema.optional),

    /**
     * @description The party sending an electronic message level response message back to the sending party of the business document.
     *
     * @summary Sender information
     */
    senderParty: PeppolInvoiceResponseSenderParty.pipe(Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'SenderParty' })),

    /**
     * @description The party, an electronic message level response was addressed to, and who is supposed to process the message level response. This
     * is the same party as the sender of the business document.
     *
     * @summary Receiver information
     */
    receiverParty: PeppolInvoiceResponseParty.pipe(Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'ReceiverParty' })),

    /**
     * @summary Document response
     */
    documentResponse: /*@__PURE__*/ PeppolInvoiceResponseDocumentResponse.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'DocumentResponse' })
    ),
  }).pipe(
    /*@__PURE__*/ annotateMetadata({
      xmlNamespace: 'urn:oasis:names:specification:ubl:schema:xsd:ApplicationResponse-2',
      xmlPrefix: 'ubl',
      xmlName: 'ApplicationResponse',
      description:
        'The invoice response is a descendant of the message level response with more fields. Effect port of `invoiceResponseSchema` (`z.extend(messageLevelResponse, ...)` → `messageLevelResponse.pipe(Schema.fieldsAssign(...))`), overriding `profileId` with `Schema.Literal(INVOICE_RESPONSE_PROFILE_ID)` plus sender/receiver/documentResponse.',
      title: 'PEPPOL Invoice Response',
      examples: [
        {
          profileId: INVOICE_RESPONSE_PROFILE_ID,
          senderParty: { partyLegalEntity: { registrationName: 'Seller Business Name AS' } },
          receiverParty: { partyLegalEntity: { registrationName: 'Buyer Business Name AS' } },
          documentResponse: {
            response: { responseCode: 'AP', effectiveDate: '2018-08-02' },
            documentReference: { id: 'inv-99876', documentTypeCode: '380' },
            issuerParty: { partyLegalEntity: { registrationName: 'Seller Business Name AS' } },
            recipientParty: { partyLegalEntity: { registrationName: 'Buyer Business Name AS' } },
          },
        },
      ],
    }),
    Schema.toStandardSchemaV1
  )
) {}

/**
 * @description Type guard that returns `true` when a decoded value is a {@link PeppolInvoiceResponse}.
 *
 * @example
 *   ```ts
 *   isPeppolInvoiceResponse(doc); // true for an invoice response ApplicationResponse
 *   ```;
 *
 * @see {@link PeppolDocumentSchema}
 */
export const isPeppolInvoiceResponse = /*@__PURE__*/ Schema.is(PeppolInvoiceResponse);
