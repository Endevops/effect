import * as Schema from 'effect/Schema';

import { CBC_NAMESPACE, CAC_NAMESPACE } from '#/schemas/namespaces.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { PeppolCountryCodeValue } from '#/schemas/values/peppol-country-code-schema.ts';

/**
 * @description An additional address line that supplements the main address line. Wraps the `cac:AddressLine` element, whose `cbc:Line` value carries
 * the text.
 *
 * @example
 *   ```ts
 *   { line: 'Building 23' }
 *   ```;
 *
 * @see {@link PeppolAddress}
 */
export class PeppolAddressLine extends Schema.Opaque<PeppolAddressLine, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description An additional address line in an address that can be used to give further details supplementing the main line.
     *
     * @summary Address line 3
     *
     * @name `cbc:Line`
     */
    line: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'Line', pii: 'address' })),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description The country of an address, expressed as a two-letter ISO 3166-1 alpha-2 code. Wraps the `cac:Country` element and its
 * `cbc:IdentificationCode`.
 *
 * @example
 *   ```ts
 *   { identificationCode: 'GB' }
 *   ```;
 *
 * @see {@link PeppolAddress}
 */
export class PeppolAddressCountryCode extends Schema.Opaque<PeppolAddressCountryCode, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description A code that identifies the country.
     *
     * @example
     *   GB;
     *
     * @summary Country code
     *
     * @name `cbc:IdentificationCode`
     */
    identificationCode: /*@__PURE__*/ PeppolCountryCodeValue.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'IdentificationCode' })
    ),
  }).pipe(/*@__PURE__*/ annotateMetadata({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'Country' }), Schema.toStandardSchemaV1)
) {}

/**
 * @description The postal address of a party, used for the seller, buyer, payee and delivery locations. Carries the street lines, city, postal zone,
 * country subdivision, country code and optional additional address lines.
 *
 * @summary Postal address
 *
 * @name `cac:PostalAddress`
 */
export class PeppolAddress extends Schema.Opaque<PeppolAddress, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description The main address line in an address.
     *
     * @example
     *   Main Street 1
     *
     * @summary Address line 1
     *
     * @name `cbc:StreetName`
     */
    streetName: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'StreetName', pii: 'address' }),
      Schema.optional
    ),

    /**
     * @description An additional address line in an address that can be used to give further details supplementing the main line.
     *
     * @example
     *   Po Box 351
     *
     * @summary Address line 2
     *
     * @name `cbc:AdditionalStreetName`
     */
    additionalStreetName: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'AdditionalStreetName', pii: 'address' }),
      Schema.optional
    ),

    /**
     * @description The common name of the city, town or village, where the address is located.
     *
     * @example
     *   London;
     *
     * @summary Seller city
     *
     * @name `cbc:CityName`
     */
    cityName: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'CityName', pii: 'address' }),
      Schema.optional
    ),

    /**
     * @description The identifier for an addressable group of properties according to the relevant postal service.
     *
     * @example
     *   W1G 8LZ
     *
     * @summary post code
     *
     * @name `cbc:PostalZone`
     */
    postalZone: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'PostalZone', pii: 'address' }),
      Schema.optional
    ),

    /**
     * @description The subdivision of a country.
     *
     * @example
     *   Region A
     *
     * @summary Seller country subdivision
     *
     * @name `cbc:CountrySubentity`
     */
    countrySubentity: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'CountrySubentity', pii: 'address' }),
      Schema.optional
    ),

    /**
     * @example
     *   Building 23
     *
     * @name `cac:AddressLine`
     */
    addressLine: /*@__PURE__*/ PeppolAddressLine.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'AddressLine', examples: [{ line: 'Building 23' }] }),
      Schema.optional
    ),

    /**
     * @example
     *   GB;
     *
     * @name `cac:Country`
     */
    countryCode: /*@__PURE__*/ PeppolAddressCountryCode.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'Country', examples: [{ identificationCode: 'BE' }] })
    ),
  }).pipe(/*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'PostalAddress' }), Schema.toStandardSchemaV1)
) {}
