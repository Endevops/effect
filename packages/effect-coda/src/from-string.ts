import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as SchemaGetter from 'effect/SchemaGetter';
import * as SchemaIssue from 'effect/SchemaIssue';

import { decodeCodaResult } from './parser.ts';
import { CodaDocument } from './schema.ts';

/**
 * @description Decode-only schema: CODA file text to all statements in the file. Encoding a document array back to text is intentionally unsupported.
 */
export const CodaDocumentsFromString = (options?: { readonly yearBase?: number; readonly validateTrailer?: boolean }) =>
  Schema.String.pipe(
    Schema.decodeTo(Schema.Array(CodaDocument), {
      decode: SchemaGetter.transformEffect((input: string, parseOptions) => {
        const result = decodeCodaResult(input, options, parseOptions);
        if (Result.isSuccess(result)) return Effect.succeed(result.success);

        const first = result.failure.at(0);
        if (first === undefined) {
          return Effect.fail(new SchemaIssue.InvalidValue({ message: 'Failed to decode CODA documents.' }, input, parseOptions));
        }
        if (parseOptions.errors === 'all' && result.failure.length > 1) {
          const issues: readonly [SchemaIssue.Issue, ...Array<SchemaIssue.Issue>] = [first, ...result.failure.slice(1)];
          return Effect.fail(new SchemaIssue.Composite(Schema.String.ast, issues, input, parseOptions));
        }
        return Effect.fail(first);
      }),
      encode: SchemaGetter.forbiddenEncoding,
    })
  );
