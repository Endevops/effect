import { Effect, Schema, SchemaGetter, SchemaIssue } from 'effect';

import { parseCoda } from './parser.ts';
import { CodaDocument } from './schema.ts';

/**
 * @description Decode-only schema: CODA file text to all statements in the file. Encoding a document array back to text is intentionally unsupported.
 */
export const CodaDocumentsFromString = Schema.String.pipe(
  Schema.decodeTo(Schema.Array(CodaDocument), {
    decode: SchemaGetter.transformEffect((input: string, options) =>
      parseCoda(input).pipe(Effect.mapError(error => new SchemaIssue.InvalidValue({ message: error.message }, input, options)))
    ),
    encode: SchemaGetter.forbiddenEncoding,
  })
);
