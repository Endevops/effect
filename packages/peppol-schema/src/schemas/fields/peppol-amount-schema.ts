import * as Schema from 'effect/Schema';

import { opaque } from '#/schemas/utils/opaque.ts';
import { PeppolCurrencyCode } from '#/schemas/values/currency-code-schema.ts';

/**
 * @description A monetary amount paired with the currency it is expressed in. Wraps a `cbc:*` amount element whose `@currencyID` attribute names the
 * currency and whose text is the value.
 *
 * @example
 *   ```ts
 *   { currencyId: 'EUR', value: 4500.0 }
 *   ```;
 *
 * @summary Monetary amount with mandatory currency
 *
 * @name cbc:* (+ @currencyID)
 */
export class PeppolAmount extends opaque<PeppolAmount>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @name \@currencyID
     */
    currencyId: /*@__PURE__*/ PeppolCurrencyCode.pipe(/*@__PURE__*/ Schema.annotate({ xmlAttribute: true, xmlName: 'currencyID', pii: 'financial' })),
    /**
     * @name #text (value)
     */
    value: /*@__PURE__*/ Schema.Finite.pipe(/*@__PURE__*/ Schema.annotate({ xmlValue: true, pii: 'financial' })),
  }).pipe(Schema.toStandardSchemaV1)
) {}
/**
 * @description Encoded form of {@link PeppolAmount} produced by the Effect Schema codec. Fields mirror the decoded shape.
 *
 * @see {@link PeppolAmount}
 */
export interface PeppolAmountEncoded extends Schema.Codec.Encoded<typeof PeppolAmount> {}
