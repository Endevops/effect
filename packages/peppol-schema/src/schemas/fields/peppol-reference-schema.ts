import * as Schema from 'effect/Schema';

import { opaque } from '#/schemas/utils/opaque.ts';

/**
 * @description A reference identifier, such as an order or sales order reference.
 *
 * @example
 *   ```ts
 *   { id: '123' }
 *   ```;
 */
export class PeppolReferenceId extends opaque<PeppolReferenceId>()(
  /*@__PURE__*/ Schema.Struct({ id: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ pii: 'identifier' })) }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description A schema for an optional reference identifier, accepting either {@link PeppolReferenceId} or `undefined`.
 *
 * @example
 *   ```ts
 *   peppolReferenceSchema; // Schema.Union([PeppolReferenceId, Schema.Undefined])
 *   ```;
 */
export const peppolReferenceSchema = /*@__PURE__*/ Schema.Union([PeppolReferenceId, Schema.Undefined]).pipe(Schema.toStandardSchemaV1);

/**
 * @description The decoded type of {@link peppolReferenceSchema}, either a {@link PeppolReferenceId} or `undefined`.
 */
export type PeppolReferenceSchema = typeof peppolReferenceSchema.Type;
