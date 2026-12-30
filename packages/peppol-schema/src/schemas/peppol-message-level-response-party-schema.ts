import * as Schema from 'effect/Schema';

import { PeppolIdentifier } from '#/schemas/fields/peppol-identifier-schema.ts';
import { CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { opaque } from '#/schemas/utils/opaque.ts';

/**
 * @description Party used as `cac:SenderParty` or `cac:ReceiverParty` on a message level response, holding the party's electronic address.
 *
 * @example
 *   ```ts
 *   { endpointId: { id: '7300010000001', schemeId: '0088' } }
 *   ```;
 *
 * @see {@link PeppolMessageLevelResponse}
 */
export class PeppolMessageLevelResponseParty extends opaque<PeppolMessageLevelResponseParty>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description Identifies the sender party's electronic address.
     *
     * @example
     *   7300010000001;
     *
     * @summary Sender/Receiver party's electronic address
     *
     * @name `cbc:EndpointID (+ @schemeID)`
     */
    endpointId: /*@__PURE__*/ PeppolIdentifier.pipe(
      /*@__PURE__*/ Schema.fieldsAssign({
        id: /*@__PURE__*/ Schema.String.pipe(/*@__PURE__*/ Schema.annotate({ xmlValue: true, pii: 'identifier' })),
        schemeId: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlName: 'schemeID', xmlAttribute: true, pii: 'identifier' }), Schema.optional),
      }),
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'EndpointID' }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}
