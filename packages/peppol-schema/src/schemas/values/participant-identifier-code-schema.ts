import * as Schema from 'effect/Schema';

import { participantIdentifierSchemesKeys } from '#/values/participant-identifier-schemes.generated.ts';

/**
 * @description A PEPPOL participant identifier scheme from the participant identifier schemes codelist.
 *
 * @example
 *   ```ts
 *   '0002';
 *   ```;
 *
 * @see {@link participantIdentifierSchemesKeys}
 */
export const PeppolParticipantIdentifierCode = /*@__PURE__*/ Schema.Literals(participantIdentifierSchemesKeys).pipe(
  /*@__PURE__*/ Schema.brand('PeppolParticipantIdentifierCode'),
  Schema.toStandardSchemaV1
);

/**
 * @description Decoded form of {@link PeppolParticipantIdentifierCode}.
 */
export type PeppolParticipantIdentifierCode = typeof PeppolParticipantIdentifierCode.Type;
