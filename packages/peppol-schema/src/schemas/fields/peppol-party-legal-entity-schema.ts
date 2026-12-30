import * as Schema from 'effect/Schema';

import { PeppolIdentifier } from '#/schemas/fields/peppol-identifier-schema.ts';
import { CAC_NAMESPACE, CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { opaque } from '#/schemas/utils/opaque.ts';
import { StringIdentifierSchema } from '#/schemas/utils/string-identifier-schema.ts';

/**
 * @description The legal entity details of a party, including the registered name and optional company identifiers.
 *
 * @example
 *   ```ts
 *   { registrationName: 'SupplierOfficialName Ltd', companyId: { id: 'GB983294' } }
 *   ```;
 *
 * @see {@link PeppolPartySchema}
 */
export class PeppolPartyLegalEntity extends opaque<PeppolPartyLegalEntity>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @example
     *   Full Formal Seller Name LTD.
     *
     * @name cbc:RegistrationName
     */
    registrationName: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'RegistrationName',
        examples: ['Full Formal Seller Name LTD.'],
        pii: 'identifier',
      })
    ),

    /**
     * @example
     *   987654321;
     *
     * @name cbc:CompanyID (+ @schemeID)
     */
    companyId: /*@__PURE__*/ StringIdentifierSchema(
      /*@__PURE__*/ PeppolIdentifier.pipe(
        /*@__PURE__*/ Schema.fieldsAssign({
          id: /*@__PURE__*/ Schema.String.pipe(/*@__PURE__*/ Schema.annotate({ xmlValue: true, pii: 'identifier' })),
          schemeId: Schema.String.pipe(Schema.annotate({ xmlName: 'schemeID', xmlAttribute: true, pii: 'identifier' }), Schema.optional),
        })
      )
    ).pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'CompanyID', examples: [{ id: '987654321' }] }),
      Schema.optional
    ),
    /**
     * @example
     *   Share capital
     *
     * @name cbc:CompanyLegalForm
     */
    companyLegalForm: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'CompanyLegalForm', examples: ['Share capital'] }),
      Schema.optional
    ),
  }).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'PartyLegalEntity' }), Schema.toStandardSchemaV1)
) {}
