import * as Schema from 'effect/Schema';

import { CAC_NAMESPACE, CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { PeppolIsoDateString } from '#/schemas/peppol-iso-date-string.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { StringIdentifierSchema } from '#/schemas/utils/string-identifier-schema.ts';
import { PeppolIcdCode } from '#/schemas/values/icd-codes-schema.ts';

import { PeppolAddress } from './peppol-address-schema.ts';

/**
 * @description The name of the party to which the goods and services are delivered. Wraps the `cac:PartyName` element of the delivery party.
 *
 * @example
 *   ```ts
 *   { name: 'Delivery party Name' }
 *   ```;
 *
 * @see {@link PeppolDeliveryParty}
 */
export class PeppolDeliveryPartyPartyName extends Schema.Opaque<PeppolDeliveryPartyPartyName, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description The name of the party to which the goods and services are delivered.
     *
     * @summary Deliver to party name
     *
     * @name `cbc:Name`
     */
    name: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'Name', pii: 'identifier' })),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description The party to which the goods and services are delivered, when it differs from the Buyer. Wraps the `cac:DeliveryParty` element.
 *
 * @example
 *   ```ts
 *   { partyName: { name: 'Delivery party Name' } }
 *   ```;
 *
 * @see {@link PeppolDelivery}
 */
export class PeppolDeliveryParty extends Schema.Opaque<PeppolDeliveryParty, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @summary PARTY NAME
     *
     * @name `cac:PartyName`
     */
    partyName: PeppolDeliveryPartyPartyName.pipe(Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'PartyName' })),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description The location at which the goods and services are delivered, identified by an identifier and an optional address. Wraps the
 * `cac:DeliveryLocation` element.
 *
 * @example
 *   ```ts
 *   { id: { id: '9483759475923478', schemeId: '0088' }, address: { cityName: 'Stockholm', countryCode: { identificationCode: 'SE' } } }
 *   ```;
 *
 * @see {@link PeppolDelivery}
 */
export class PeppolDeliveryLocation extends Schema.Opaque<PeppolDeliveryLocation, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description An identifier for the location at which the goods and services are delivered.
     *
     * @example
     *   `83745498753497`;
     *
     * @summary Deliver to location identifier
     *
     * @name `cbc:ID`
     */
    id: /*@__PURE__*/ StringIdentifierSchema(
      /*@__PURE__*/ Schema.Struct({
        /**
         * @description An identifier for the location at which the goods and services are delivered.
         *
         * @example
         *   `83745498753497`;
         *
         * @summary Deliver to location identifier
         *
         * @name `#text`
         */
        id: /*@__PURE__*/ Schema.String.pipe(/*@__PURE__*/ Schema.annotate({ xmlValue: true })),
        /**
         * @description The identification scheme identifier of the Deliver to location identifier.
         *
         * @summary Deliver to location identifier identification scheme identifier
         *
         * @name `@schemeID`
         */
        schemeId: /*@__PURE__*/ PeppolIcdCode.pipe(
          /*@__PURE__*/ Schema.annotate({
            xmlAttribute: true,
            xmlName: 'schemeID',
            description: 'The identification scheme identifier of the Deliver to location identifier.',
            title: 'Deliver to location identifier identification scheme identifier',
          }),
          Schema.optional
        ),
      })
    ).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID' }), Schema.optional),
    /**
     * @description A groupd of business terms providing infomation about the address to which goods and services invoiced were or are delivered.
     *
     * @summary Deliver to address
     *
     * @name `cac:Address`
     */
    address: PeppolAddress.pipe(Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'Address' }), Schema.optional),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description Information about the delivery of the goods and services, such as the actual delivery date, the delivery location and the delivery
 * party. Wraps the `cac:Delivery` element.
 *
 * @example
 *   ```ts
 *   { actualDeliveryDate: '2017-11-01', deliveryLocation: { id: { id: '9483759475923478' } } }
 *   ```;
 *
 * @see {@link PeppolDeliveryLocation}
 */
export class PeppolDelivery extends Schema.Opaque<PeppolDelivery, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description Th edate on which the supply of goods or services was made or completed.
     *
     * @example
     *   2017 - 12 - 01;
     *
     * @summary Actual delivery date
     *
     * @format `YYYY-MM-DD`
     *
     * @name cbc:ActualDeliveryDate
     */
    actualDeliveryDate: /*@__PURE__*/ PeppolIsoDateString.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'ActualDeliveryDate',
        description: 'Th edate on which the supply of goods or services was made or completed.',
        title: 'Actual delivery date',
        examples: ['2017 - 12 - 01'],
      }),
      Schema.optional
    ),
    /**
     * @name `cac:DeliveryLocation`
     */
    deliveryLocation: /*@__PURE__*/ PeppolDeliveryLocation.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'DeliveryLocation' }),
      Schema.optional
    ),

    /**
     * @summary Delivery party
     *
     * @name `cac:DeliveryParty`
     */
    deliveryParty: /*@__PURE__*/ PeppolDeliveryParty.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'DeliveryParty' }),
      Schema.optional
    ),
  }).pipe(
    /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'Delivery', description: 'DELIVERY INFORMATION.' }),
    Schema.toStandardSchemaV1
  )
) {}
