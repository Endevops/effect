import * as Schema from 'effect/Schema';

import { CAC_NAMESPACE, CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { opaque } from '#/schemas/utils/opaque.ts';

/**
 * @description A reference to the order line that the Invoice line fulfils. Wraps the `cac:OrderLineReference` element and its `cbc:LineID`.
 *
 * @example
 *   ```ts
 *   { lineId: '123' }
 *   ```;
 */
export class PeppolOrderLineReference extends opaque<PeppolOrderLineReference>()(
  /*@__PURE__*/ Schema.Struct({
    lineId: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'LineID',
        pii: 'identifier',
        description: 'A unique identifier for the individual line within the Order.',
        title: 'Order line identifier',
        examples: ['123'],
      })
    ),
  }).pipe(
    /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'OrderLineReference', title: 'Order line reference' }),
    Schema.toStandardSchemaV1
  )
) {}
