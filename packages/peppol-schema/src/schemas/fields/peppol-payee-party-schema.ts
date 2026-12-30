import * as Schema from 'effect/Schema';

import { PeppolIdentifier } from '#/schemas/fields/peppol-identifier-schema.ts';
import { CAC_NAMESPACE, CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { PeppolIcdCode } from '#/schemas/values/icd-codes-schema.ts';

export class PeppolPayeePartyName extends Schema.Opaque<PeppolPayeePartyName, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    name: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'Name', pii: 'identifier' })),
  }).pipe(Schema.toStandardSchemaV1)
) {}

export class PeppolPayeePartyLegalEntity extends Schema.Opaque<PeppolPayeePartyLegalEntity, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description An identifier issued by an official registrar that identifies the payee as a legal entity or person.
     *
     * @example
     *   `FR932874294`;
     *
     * @summary Payee legal registration identifier
     *
     * @name `cbc:CompanyID`
     */
    companyId: /*@__PURE__*/ PeppolIdentifier.pipe(
      /*@__PURE__*/ Schema.fieldsAssign({
        /**
         * @description An identifier issued by an official registrar that identifies the payee as a legal entity or person.
         *
         * @example
         *   `FR932874294`;
         *
         * @summary Payee legal registration identifier
         *
         * @name `#text`
         */
        id: /*@__PURE__*/ Schema.String.pipe(/*@__PURE__*/ Schema.annotate({ xmlValue: true, pii: 'identifier' })),
        /**
         * @description The identification scheme identifier of the Payee legal registration identifier.
         *
         * @summary Payee legal registration identifier identification scheme identifier
         *
         * @name `@schemeID`
         */
        schemeId: /*@__PURE__*/ PeppolIcdCode.pipe(
          /*@__PURE__*/ Schema.annotate({
            xmlAttribute: true,
            xmlName: 'schemeID',
            description: 'The identification scheme identifier of the Payee legal registration identifier.',
            title: 'Payee legal registration identifier identification scheme identifier',
            pii: 'identifier',
          }),
          Schema.optional
        ),
      }),
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'CompanyID' }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

export class PeppolPayeePartyIdentification extends Schema.Opaque<PeppolPayeePartyIdentification, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description This element is used for both the identification of the Payee, or the unique banking reference identifier of Payee (assigned by
     * the Payee bank.) For payee identification use ICD code list, for SEPA bank assigned creditor reference, use SEPA.
     *
     * @summary Payee identifier or bank assigned crditor identifier
     *
     * @name `cbc:ID`
     */
    id: /*@__PURE__*/ PeppolIdentifier.pipe(
      /*@__PURE__*/ Schema.fieldsAssign({
        /**
         * @description This element is used for both the identification of the Payee, or the unique banking reference identifier of Payee (assigned
         * by the Payee bank.) For payee identification use ICD code list, for SEPA bank assigned creditor reference, use SEPA.
         *
         * @summary Payee identifier or bank assigned crditor identifier
         *
         * @name `#text`
         */
        id: /*@__PURE__*/ Schema.String.pipe(/*@__PURE__*/ Schema.annotate({ xmlValue: true, pii: 'identifier' })),
        /**
         * @description The identification scheme identifier of the payee identifier. For bank assigned creditor identifier (BT-90), value MUST be
         * "SEPA"
         *
         * @summary Payee or bank assigned creditor identifier identification scheme identifier
         *
         * @name `@schemeID`
         */
        schemeId: /*@__PURE__*/ Schema.String.pipe(
          /*@__PURE__*/ Schema.annotate({
            xmlAttribute: true,
            xmlName: 'schemeID',
            description:
              'The identification scheme identifier of the payee identifier. For bank assigned creditor identifier (BT-90), value MUST be "SEPA"',
            title: 'Payee or bank assigned creditor identifier identification scheme identifier',
            pii: 'identifier',
          }),
          Schema.optional
        ),
      }),
      Schema.optional,
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID' })
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description A group of business terms providing information about the Payee, i.e. the role that received the payment. Shall be used wwhen the
 * payee is different from the seller.
 *
 * @summary PAYEE
 *
 * @name cac:PayeeParty
 */
export class PeppolPayeeParty extends Schema.Opaque<PeppolPayeeParty, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @summary PARTY IDENTIFICATION
     *
     * @name `cac:PartyIdentification`
     */
    partyIdentification: /*@__PURE__*/ PeppolPayeePartyIdentification.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CAC_NAMESPACE,
        xmlPrefix: 'cac',
        xmlName: 'PartyIdentification',
        title: 'Party Identification',
      }),
      Schema.optional
    ),

    /**
     * @description The name of the payee.
     *
     * @example
     *   `Payee Name Ltd`;
     *
     * @summary Payee name
     *
     * @name `cac:PartyName`
     */
    partyName: /*@__PURE__*/ PeppolPayeePartyName.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CAC_NAMESPACE,
        xmlPrefix: 'cac',
        xmlName: 'PartyName',
        title: 'Party Name',
        description: 'The name of the payee.',
        examples: [{ name: 'Payee Name Ltd' }],
      })
    ),

    /**
     * @summary PARTY LEGAL ENTITY
     *
     * @name `cac:PartyLegalEntity`
     */
    partyLegalEntity: /*@__PURE__*/ PeppolPayeePartyLegalEntity.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'PartyLegalEntity' }),
      Schema.optional
    ),
  }).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'PayeeParty' }), Schema.toStandardSchemaV1)
) {}
