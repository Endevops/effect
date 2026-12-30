import * as Schema from 'effect/Schema';

import { documentTypesScheme } from '#/values/document-type.generated.ts';

/**
 * @description A PEPPOL document type scheme, for example `busdox-docid-qns` or `peppol-doctype-wildcard`.
 *
 * @example
 *   ```ts
 *   'busdox-docid-qns';
 *   ```;
 *
 * @see {@link documentTypesScheme}
 */
const [firstScheme, ...otherSchemes] = documentTypesScheme;
if (firstScheme === undefined) throw new Error('documentTypesScheme must not be empty');

export const PeppolDocumentTypeScheme = Schema.Literals([firstScheme, ...otherSchemes]).pipe(Schema.toStandardSchemaV1);

/**
 * @description Decoded form of {@link PeppolDocumentTypeScheme}.
 */
export type PeppolDocumentTypeScheme = typeof PeppolDocumentTypeScheme.Type;
