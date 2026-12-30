import * as Schema from 'effect/Schema';

import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { opaque } from '#/schemas/utils/opaque.ts';
import { PeppolQuantityUnitCode } from '#/schemas/values/quantity-unit-codes-schema.ts';

/**
 * @description A quantity value with an optional unit of measure code.
 *
 * @summary Quantity with optional unit code
 *
 * @name `cbc:* (+ @unitCode)`
 */
export class PeppolQuantity extends opaque<PeppolQuantity>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @name `#text (value)`
     */
    value: /*@__PURE__*/ Schema.Finite.pipe(/*@__PURE__*/ annotateMetadata({ xmlValue: true, examples: [10], pii: 'financial' })),

    /**
     * @name `@unitCode`
     */
    unitCode: /*@__PURE__*/ PeppolQuantityUnitCode.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlName: 'unitCode', pii: 'financial', xmlAttribute: true, examples: ['C62'] }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}
