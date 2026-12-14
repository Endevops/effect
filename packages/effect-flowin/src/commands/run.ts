import type { Layer } from 'effect';
import type * as HttpClient from 'effect/http/HttpClient';

/**
 * @description Shared plumbing for the CLI command groups: run one Flowin GET operation on the given layer and print its result as pretty JSON on
 * stdout. A raw string result (a downloaded Peppol document) is printed verbatim instead.
 */
import { Console, Effect, Predicate, Schema } from 'effect';
import * as Flag from 'effect/cli/Flag';

import type { Credentials, FlowinHttpClient } from '#/credentials.ts';
import type { ConfigError } from '#/errors.ts';

/**
 * @description The layer a command group runs its operations on: the credentials and mutual-TLS client. `CredentialsFromEnv` in production, a
 * scripted layer in tests.
 */
export type FlowinLayer = Layer.Layer<Credentials | FlowinHttpClient | HttpClient.HttpClient, ConfigError>;

const encodeJson = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown, { space: 2 }));

/**
 * @description The flags both document-list commands take: the required status-change window, an optional supplier filter, and paging.
 */
export const statusChangedFlags = {
  fromStatusChanged: Flag.String('from-status-changed').pipe(
    Flag.withDescription('Start of the status-change window, ISO 8601 with offset (required, within 7 days of the end)')
  ),
  pageNumber: Flag.optional(Flag.Int('page-number').pipe(Flag.withDescription('Page number (page[number])'))),
  pageSize: Flag.optional(Flag.Int('page-size').pipe(Flag.withDescription('Page size, 1-2000 (page[size])'))),
  supplierId: Flag.optional(Flag.String('supplier-id')),
  toStatusChanged: Flag.optional(Flag.String('to-status-changed').pipe(Flag.withDescription('End of the status-change window'))),
};

const errorText = (error: unknown) =>
  Effect.gen(function* () {
    const body = Predicate.isObject(error) ? { ...error, message: error instanceof Error ? error.message : undefined } : { message: String(error) };
    return yield* encodeJson(body);
  }).pipe(Effect.orElseSucceed(() => String(error)));

/**
 * @description Run `effect` on `layer`, then print the result as JSON on stdout. Failures (typed API errors, token and config errors) are printed as
 * JSON on stderr and fail, so the process exits non-zero with stdout clean.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- internal CLI helper, called directly at each leaf handler
export const call = <A, E>(
  effect: Effect.Effect<A, E, Credentials | FlowinHttpClient | HttpClient.HttpClient>,
  layer: FlowinLayer
): Effect.Effect<void, E | ConfigError | Schema.SchemaError> =>
  Effect.gen(function* () {
    // oxlint-disable-next-line effecttsgo/strict-effect-provide -- leaf CLI handlers are the entry point; providing the layer here keeps --help working without FLOWIN_* set
    const result = yield* effect.pipe(Effect.provide(layer));
    const text = typeof result === 'string' ? result : yield* encodeJson(result);
    yield* Console.log(text);
  }).pipe(
    Effect.matchEffect({
      onFailure: error =>
        Effect.gen(function* () {
          const text = yield* errorText(error);
          yield* Console.error(text);
          return yield* Effect.fail(error);
        }),
      onSuccess: () => Effect.void,
    })
  );
