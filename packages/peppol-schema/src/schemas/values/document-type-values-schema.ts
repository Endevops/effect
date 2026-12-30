import * as Record from 'effect/Record';
import * as Schema from 'effect/Schema';

import { documentTypesTable } from '#/values/document-type.generated.ts';

const values = /*@__PURE__*/ Record.values(documentTypesTable).flat();

/**
 * @description The value part of a PEPPOL document type identifier (the portion after the scheme prefix) from the known document type table.
 *
 * @see {@link documentTypesTable}
 */
export const PeppolDocumentTypeValue = /*@__PURE__*/ Schema.String.check(Schema.makeFilter((val: string) => values.includes(val))).pipe(
  Schema.toStandardSchemaV1
);

/**
 * @description Decoded form of {@link PeppolDocumentTypeValue}.
 */
export type PeppolDocumentTypeValue = typeof PeppolDocumentTypeValue.Type;
