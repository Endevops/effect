/**
 * @description Shared plumbing for the CLI command groups: run one Flowin GET operation and print its result as pretty JSON on stdout. A raw string
 * result (a downloaded Peppol document) is printed verbatim instead. Command factories take no layer: handlers read the global credential settings,
 * which override the `FLOWIN_*` environment (see `credentialsWithOverrides`).
 */

import type * as HttpClient from 'effect/http/HttpClient';
import type * as PlatformError from 'effect/PlatformError';

import * as EffectConfig from '@distilled.cloud/core/config';
import * as Arr from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as FileSystem from 'effect/FileSystem';
import * as HttpClientRequest from 'effect/http/HttpClientRequest';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Rec from 'effect/Record';
import * as Redacted from 'effect/Redacted';
import * as Runtime from 'effect/Runtime';
import * as Schema from 'effect/Schema';
import * as Stdio from 'effect/Stdio';
import * as Stream from 'effect/Stream';
import * as Str from 'effect/String';

import type { Credentials, CredentialsOverrides, FlowinHttpClient } from '#/credentials.ts';
import type { ConfigError } from '#/errors.ts';

import { credentialsWithOverrides } from '#/credentials.ts';

import type { CredentialSettingIds } from './flags.ts';

import {
  baseUrlSetting,
  caSetting,
  certKeySetting,
  certPassphraseFileSetting,
  certPassphraseSetting,
  certSetting,
  clientIdSetting,
  clientSecretFileSetting,
  clientSecretSetting,
  requestTimeoutSetting,
  tokenUrlSetting,
} from './flags.ts';

const encodeJson = /*@__PURE__*/ Schema.encodeUnknownEffect(/*@__PURE__*/ Schema.fromJsonString(Schema.Unknown, { space: 2 }));

// Secret files are written with `echo`, so drop the trailing newline(s) they carry; an interior or leading character is the secret itself.
const trimTrailingNewlines = (value: string) => Str.replace(/[\r\n]+$/, '')(value);

// A secret file that is empty after trimming counts as absent, so precedence falls through to the argv flag and then the env, matching the
// empty-value filtering in `resolveCredentialsConfig`.
const secretFromFile = (file: Option.Option<string>, argv: Option.Option<Redacted.Redacted>): Option.Option<Redacted.Redacted> =>
  file.pipe(
    Option.map(trimTrailingNewlines),
    Option.filter(value => Str.trim(value) !== ''),
    Option.map(value => Redacted.make(value)),
    Option.orElse(() => argv)
  );

const readOverrides = /*@__PURE__*/ Effect.gen(function* () {
  const clientId = yield* clientIdSetting;
  const clientSecret = yield* clientSecretSetting;
  const clientSecretFile = yield* clientSecretFileSetting;
  const apiBaseUrl = yield* baseUrlSetting;
  const tokenUrl = yield* tokenUrlSetting;
  const requestTimeoutMillis = yield* requestTimeoutSetting;
  const cert = yield* certSetting;
  const key = yield* certKeySetting;
  const ca = yield* caSetting;
  const passphrase = yield* certPassphraseSetting;
  const passphraseFile = yield* certPassphraseFileSetting;
  // The *-file flags win over the deprecated argv secret flags, which win over the FLOWIN_* env (see `credentialsWithOverrides`).
  const secret = secretFromFile(clientSecretFile, clientSecret).pipe(Option.getOrUndefined);
  const passphraseValue = secretFromFile(passphraseFile, passphrase).pipe(Option.getOrUndefined);
  const overrides: CredentialsOverrides = {
    clientId: Option.getOrUndefined(clientId),
    clientSecret: secret,
    apiBaseUrl: Option.getOrUndefined(apiBaseUrl),
    tokenUrl: Option.getOrUndefined(tokenUrl),
    requestTimeoutMillis: Option.getOrUndefined(requestTimeoutMillis),
    cert: cert.pipe(
      Option.map(value => Redacted.make(value)),
      Option.getOrUndefined
    ),
    key: key.pipe(
      Option.map(value => Redacted.make(value)),
      Option.getOrUndefined
    ),
    ca: ca.pipe(
      Option.map(value => Redacted.make(value)),
      Option.getOrUndefined
    ),
    passphrase: passphraseValue,
  };
  return overrides;
});

const MAX_ERROR_DEPTH = 6;

interface ScalarResult {
  readonly done: boolean;
  readonly value?: unknown;
}

const primitiveTypes = /*@__PURE__*/ new Set(['string', 'boolean', 'number']);
const isPrimitive = (value: unknown): value is string | boolean | number => primitiveTypes.has(typeof value);
const primitiveValue = (value: string | boolean | number): unknown => (typeof value === 'number' && !Number.isFinite(value) ? String(value) : value);
const symbolValue = (value: symbol): string => value.description ?? 'Symbol()';

const specialPrimitiveJson = (value: unknown): ScalarResult => {
  if (Redacted.isRedacted(value)) return { done: true, value: '<redacted>' };
  if (typeof value === 'bigint') return { done: true, value: value.toString() };
  if (typeof value === 'function') return { done: true, value: '<function>' };
  if (typeof value === 'symbol') return { done: true, value: symbolValue(value) };
  return { done: false };
};

const scalarErrorJson = (value: unknown): ScalarResult => {
  if (value === null || value === undefined) return { done: true, value };
  if (isPrimitive(value)) return { done: true, value: primitiveValue(value) };
  return specialPrimitiveJson(value);
};

const withErrorFields = (out: Record<string, unknown>, error: Error, seen: Set<object>, depth: number): Record<string, unknown> => {
  if (out['message'] === undefined) out['message'] = error.message;
  if (out['_tag'] === undefined && out['name'] === undefined) out['name'] = error.name;
  if ('cause' in error && error.cause !== undefined && !('cause' in out)) {
    out['cause'] = errorJson(error.cause, seen, depth + 1);
  }
  return out;
};

const objectErrorJson = (value: object, seen: Set<object>, depth: number): unknown => {
  if (Arr.isArray(value)) return Arr.map(value, item => errorJson(item, seen, depth + 1));
  // Only the method and URL of a request matter, never its headers (Authorization) or body bytes.
  if (HttpClientRequest.isHttpClientRequest(value)) return { method: value.method, url: value.url };
  const out: Record<string, unknown> = {};
  if (!Predicate.isObject(value)) return out;
  for (const key of Rec.keys(value)) {
    if (key === 'stack' || Str.startsWith('~')(key)) continue;
    const entry = errorJson(value[key], seen, depth + 1);
    if (entry !== undefined) out[key] = entry;
  }
  return value instanceof Error ? withErrorFields(out, value, seen, depth) : out;
};

/**
 * @description Turn any failure into plain JSON-safe data, keeping the full cause chain (transport errors, nested causes, error codes) and redacting
 * secrets. Non-enumerable Error fields (`message`, `cause`) and `Error` objects that JSON.stringify would render as `{}` are included.
 */
const errorJson = (value: unknown, seen: Set<object> = new Set(), depth = 0): unknown => {
  const scalar = scalarErrorJson(value);
  if (scalar.done) return scalar.value;
  if (typeof value !== 'object' || value === null) return '<unknown>';
  if (depth >= MAX_ERROR_DEPTH) return '<max depth>';
  if (seen.has(value)) return '<circular>';
  seen.add(value);
  try {
    return objectErrorJson(value, seen, depth);
  } finally {
    seen.delete(value);
  }
};

const errorText = (error: unknown) => encodeJson(errorJson(error)).pipe(Effect.orElseSucceed(() => String(error)));

const agentEnvironmentVariables = [
  'OPENCODE_SESSION_ID',
  'T3CODE_CLI_PATH',
  'CLAUDECODE',
  'CLAUDE_CODE_ENTRYPOINT',
  'CURSOR_AGENT',
  'CODEX_SANDBOX',
  'GEMINI_CLI',
  'AIDER_MODEL',
] as const;

/**
 * @description Whether the CLI is driven by an AI agent or a non-interactive pipe instead of a human terminal. Agents get machine-readable JSON
 * failures on stderr; humans get the runtime's pretty console error report.
 */
const isAgentInvocation = (stdio: Stdio.Stdio) =>
  Effect.gen(function* () {
    if (!(yield* stdio.stdoutIsTerminal)) return true;
    for (const name of agentEnvironmentVariables) {
      const value = yield* EffectConfig.option(EffectConfig.String(name)).pipe(Effect.orElseSucceed(() => Option.none<string>()));
      if (Option.isSome(value)) return true;
    }
    return false;
  });

const writeLine = (stdio: Stdio.Stdio, output: 'stdout' | 'stderr', text: string) => Stream.make(`${text}\n`).pipe(Stream.run(stdio[output]()));

// `call` already prints the failure as JSON on stderr; stop `runMain` from logging the same failure again.
const markReported = (error: unknown): void => {
  if (typeof error !== 'object' || error === null) return;
  try {
    Object.defineProperty(error, Runtime.errorReported, { value: false, configurable: true });
  } catch {
    // Frozen error objects keep the duplicate log, but the JSON error is still printed.
  }
};

/**
 * @description Report `effect`'s failure as JSON on stderr (for agent invocations) and fail, so the process exits non-zero with stdout clean.
 * Successes pass through. Needs no credentials, so flag-validation failures run through it before any credential provisioning is attempted.
 */
export const withErrorReporting = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E | PlatformError.PlatformError, R | Stdio.Stdio> =>
  effect.pipe(
    Effect.matchEffect({
      onFailure: error =>
        Effect.gen(function* () {
          const stdio = yield* Stdio.Stdio;
          if (yield* isAgentInvocation(stdio)) {
            const text = yield* errorText(error);
            yield* writeLine(stdio, 'stderr', text);
            markReported(error);
          }
          return yield* Effect.fail(error);
        }),
      onSuccess: result => Effect.succeed(result),
    })
  );

/**
 * @description Run `effect` (one generated GET operation) on credentials resolved from the global credential flags over the `FLOWIN_*` environment,
 * then `handle` its result. Failures (typed API errors, token and config errors) are reported by {@link withErrorReporting}.
 */
const runReported = <A, E, R, HR>(
  effect: Effect.Effect<A, E, R>,
  handle: (result: A) => Effect.Effect<void, Schema.SchemaError | PlatformError.PlatformError, HR>
): Effect.Effect<
  void,
  E | ConfigError | Schema.SchemaError | PlatformError.PlatformError,
  Exclude<R, Credentials | FlowinHttpClient | HttpClient.HttpClient> | CredentialSettingIds | Stdio.Stdio | HR
> =>
  Effect.gen(function* () {
    const overrides = yield* readOverrides;
    // oxlint-disable-next-line effecttsgo/strict-effect-provide -- leaf CLI handlers are the entry point; providing credentials here, after flag parsing, keeps --help working without any FLOWIN_* set
    const result = yield* effect.pipe(Effect.provide(credentialsWithOverrides(overrides)));
    yield* handle(result);
  }).pipe(withErrorReporting);

/**
 * @description Run `effect` (one generated GET operation) and print its result as pretty JSON on stdout. A raw string result is printed verbatim
 * instead.
 */
export const call = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  runReported(effect, result =>
    Effect.gen(function* () {
      const stdio = yield* Stdio.Stdio;
      const text = typeof result === 'string' ? result : yield* encodeJson(result);
      yield* writeLine(stdio, 'stdout', text);
    })
  );

/**
 * @description A downloaded document, as {@link callDownload} writes it: its media type (when the server sent one) and its exact bytes.
 */
export interface DownloadedDocument {
  readonly contentType: string | undefined;
  readonly bytes: Uint8Array;
}

/**
 * @description A command-line usage failure (an invalid flag combination), reported like any other failure: as JSON on stderr for agents.
 */
export class CliUsageError extends Schema.TaggedError<CliUsageError, { readonly brand: unique symbol }>()('CliUsageError', {
  message: Schema.String,
}) {}

/**
 * @description Run a download operation and write its bytes verbatim to `output`, printing a JSON summary (path, media type, size) on stdout — never
 * the document itself. Curried so it composes as `effect.pipe(callDownload(output))`.
 */
export const callDownload =
  (output: string) =>
  <E, R>(effect: Effect.Effect<DownloadedDocument, E, R>) =>
    runReported(effect, document =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        yield* fileSystem.writeFile(output, document.bytes);
        const stdio = yield* Stdio.Stdio;
        const text = yield* encodeJson({ contentType: document.contentType ?? null, output, size: document.bytes.length });
        yield* writeLine(stdio, 'stdout', text);
      })
    );
