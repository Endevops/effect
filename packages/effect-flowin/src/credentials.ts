/**
 * @description Flowin credentials -- hand-written.
 *
 * Flowin authenticates with an OAuth2 client-credentials token sent as `Authorization: Bearer <token>`. The `Credentials` service resolves the
 * current credentials on every request (the protocol resolves it per request on the calling fiber), so a token minted here is reused until just
 * before the server expiry. The service also drops the cached token on demand: the protocol does so after a 401, remints, and retries once.
 */

import type * as HttpClientResponse from 'effect/http/HttpClientResponse';

import * as DistilledErrors from '@distilled.cloud/core/errors';
import * as NodeHttpClient from '@effect/platform-node/NodeHttpClient';
import * as Arr from 'effect/Array';
import * as Cause from 'effect/Cause';
import * as Clock from 'effect/Clock';
import * as EffectConfig from 'effect/Config';
import * as Context from 'effect/Context';
import * as DateTime from 'effect/DateTime';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import * as Base64 from 'effect/encoding/Base64';
import * as Exit from 'effect/Exit';
import * as HttpClient from 'effect/http/HttpClient';
import * as HttpClientRequest from 'effect/http/HttpClientRequest';
import * as Layer from 'effect/Layer';
import * as Metric from 'effect/Metric';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Redacted from 'effect/Redacted';
import * as Ref from 'effect/Ref';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import * as Str from 'effect/String';

import {
  FlowinTokenRequestNetworkError,
  FlowinTokenRequestRejected,
  FlowinTokenRequestServerError,
  FlowinTokenRequestTimedOut,
  FlowinTokenResponseInvalid,
  FlowinTokenResponseUnreadable,
} from './errors.ts';

/**
 * @description Mint a new token when the cached one has less than this left.
 */
const TOKEN_REFRESH_WINDOW_MS = 30_000;

/**
 * @description The API root advertised by the OpenAPI document.
 */
export const DEFAULT_API_BASE_URL = 'https://flowin-einvoicing-int.api.wolterskluwer.cloud/einvoicing';

/**
 * @description Per-request timeout applied to API operations when `requestTimeoutMillis` is not configured.
 */
export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

/**
 * @description Largest token endpoint response body read into memory. A token response is a few hundred bytes; anything larger fails the mint.
 */
export const MAX_TOKEN_RESPONSE_BYTES = 16_384;

/**
 * @description Largest excerpt of a failed token response kept on the typed error (and in its message).
 */
export const MAX_TOKEN_ERROR_BODY_BYTES = 512;

/**
 * @description Appended to a token error excerpt that was cut short, so the truncation is visible in the body and message.
 */
const TOKEN_ERROR_TRUNCATED_MARKER = '…[truncated]';

/**
 * @description Time limit of one mint, interrupted and failed with {@link FlowinTokenRequestTimedOut} once it passes.
 */
const MINT_TIMEOUT_MS = 60_000;
/**
 * @description How often a call waiting on another call's mint checks again.
 */
const POLL_MS = 20;
/**
 * @description How long after the mint limit a waiting call takes over a mint whose owner has vanished.
 */
const TAKEOVER_MARGIN_MS = 1000;

const isLocalhostHostname = (hostname: string): boolean => {
  const host = Str.replaceAll(/^\[|\]$/g, '')(hostname);
  return host === 'localhost' || Str.endsWith('.localhost')(host) || host === '127.0.0.1' || host === '::1';
};

/**
 * @description Why `url` cannot be a Flowin endpoint, or `None` when it can. Endpoints must be `https:` because they carry the client secret and the
 * mutual-TLS handshake; plain `http:` is allowed only on localhost, where the existing tests run.
 */
export function endpointUrlError(label: string, url: string): Option.Option<string>;
export function endpointUrlError(label: string): (url: string) => Option.Option<string>;
export function endpointUrlError(label: string, url?: string): Option.Option<string> | ((url: string) => Option.Option<string>) {
  const check = (value: string): Option.Option<string> => {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      return Option.some(`${label} is not a valid URL: ${value}`);
    }
    if (parsed.protocol === 'https:') return Option.none();
    if (parsed.protocol === 'http:' && isLocalhostHostname(parsed.hostname)) return Option.none();
    return Option.some(`${label} must use https (http is only allowed on localhost): ${value}`);
  };
  return url === undefined ? check : check(url);
}

const requestTimeoutError = (label: string, timeoutMs: number): Option.Option<string> =>
  Number.isFinite(timeoutMs) && timeoutMs > 0 ? Option.none() : Option.some(`${label} must be a positive number of milliseconds`);

/**
 * @description The OAuth2 token response the client reads. Only the access token and its lifetime are used.
 */
const TokenResponse = /*@__PURE__*/ Schema.Struct({ access_token: Schema.NonEmptyString, expires_in: /*@__PURE__*/ Schema.optional(Schema.Finite) });

/**
 * @description What a call sends and resolves its token with.
 */
export interface Config {
  /**
   * @description OAuth2 bearer token for the Flowin API.
   */
  readonly token: Redacted.Redacted;
  /**
   * @description API root, without a trailing slash.
   */
  readonly apiBaseUrl: string;
}

/**
 * @description Errors resolving credentials can raise: the token request's, one class per failure kind. Narrow with `catchTag` on the `_tag` of the
 * class you handle.
 */
export type CredentialsError =
  | FlowinTokenRequestNetworkError
  | FlowinTokenRequestRejected
  | FlowinTokenRequestServerError
  | FlowinTokenResponseUnreadable
  | FlowinTokenResponseInvalid
  | FlowinTokenRequestTimedOut;

/**
 * @description What the `Credentials` service provides.
 */
export interface CredentialsService {
  /**
   * @description Resolves the current credentials, minting a token when the cached one is stale or absent. Fails only when that token request fails,
   * with {@link CredentialsError}.
   */
  readonly resolve: Effect.Effect<Config, CredentialsError>;
  /**
   * @description Drops the cached token so the next {@link resolve} mints a fresh one. A mint already in flight is left to finish and cache its
   * token. The protocol calls this after a 401.
   */
  readonly invalidate: Effect.Effect<void>;
  /**
   * @description Per-request timeout for API operations, in milliseconds, as configured when this layer was built. Hand-written credential layers may
   * omit it; the protocol then applies {@link DEFAULT_REQUEST_TIMEOUT_MS}.
   */
  readonly requestTimeoutMillis?: number;
}

/**
 * @description Resolves the current credentials on every request and drops the cached token on demand. The layer reads and checks what it is given
 * when it is built, so {@link CredentialsService.resolve} fails only when the token request it makes at run time fails.
 */
export class Credentials extends /*@__PURE__*/ Context.Service<Credentials, CredentialsService>()('@endevops/effect-flowin/credentials') {}

/**
 * @description Flowin's gateway requires mutual TLS: every connection presents this client certificate. Both values are PEM content.
 */
export interface ClientCertificateConfig {
  /**
   * @description Certificate authority, PEM encoded.
   */
  readonly ca: Redacted.Redacted;
  /**
   * @description Client certificate, PEM encoded.
   */
  readonly cert: Redacted.Redacted;
  /**
   * @description Private key for {@link cert}, PEM encoded.
   */
  readonly key: Redacted.Redacted;
  /**
   * @description Passphrase of an encrypted private key.
   */
  readonly passphrase?: Redacted.Redacted;
}

/**
 * @description Flowin's own `HttpClient`. It is a separate service on purpose: the client presents the mandatory client certificate, so an ambient
 * `effect/http/HttpClient.HttpClient` must never be picked up by a Flowin call.
 */
export class FlowinHttpClient
  extends /*@__PURE__*/ Context.Service<FlowinHttpClient, HttpClient.HttpClient>()('@endevops/effect-flowin/credentials/FlowinHttpClient') {}

/**
 * @description The HTTPS client each Flowin request goes through, presenting the client certificate. The token request uses it too.
 */
export const httpClient = /*@__PURE__*/ (certificate: ClientCertificateConfig): Layer.Layer<FlowinHttpClient> =>
  Layer.effect(FlowinHttpClient, HttpClient.HttpClient).pipe(
    Layer.provide(
      NodeHttpClient.layerNodeHttpOptions({
        ca: Redacted.value(certificate.ca),
        cert: Redacted.value(certificate.cert),
        key: Redacted.value(certificate.key),
        passphrase: Predicate.isUndefined(certificate.passphrase) ? undefined : Redacted.value(certificate.passphrase),
      })
    )
  );

/**
 * @description A client secret plus the endpoint overrides the spec does not make configurable.
 */
export interface ClientCredentialsConfig {
  /**
   * @description OAuth2 client id.
   */
  readonly clientId: string;
  /**
   * @description OAuth2 client secret.
   */
  readonly clientSecret: Redacted.Redacted;
  /**
   * @description API root. Defaults to {@link DEFAULT_API_BASE_URL}.
   */
  readonly apiBaseUrl: string;
  /**
   * @description Token endpoint. Defaults to `/oauth2/token` on the API origin.
   */
  readonly tokenUrl?: string;
  /**
   * @description Mint a new token this many milliseconds before the server expiry.
   */
  readonly refreshWindowMillis?: number;
  /**
   * @description Timeout of one API request, in milliseconds. A request that runs past it fails with `FlowinRequestTimedOut` instead of hanging the
   * fiber. Defaults to {@link DEFAULT_REQUEST_TIMEOUT_MS}; the token mint has its own 60s limit.
   */
  readonly requestTimeoutMillis?: number;
}

const removeTrailingSlash = /*@__PURE__*/ Str.replace(/\/+$/, '');
const decodeTokenResponse = /*@__PURE__*/ Schema.decodeUnknownEffect(TokenResponse, { errors: 'all' });
const decodeJsonText = /*@__PURE__*/ Schema.decodeEffect(/*@__PURE__*/ Schema.fromJsonString(Schema.Unknown));

/**
 * @description Form-encodes one Basic credential per RFC 6749 Appendix B, so a secret containing `:`, `+`, `/`, whitespace or non-ASCII reaches the
 * token endpoint intact. `encodeURIComponent` leaves the RFC 3986 unreserved characters and the Appendix B mark characters (`-`, `.`, `_`, `~`, `!`,
 * `*`, `'`, `(`, `)`) literal and percent-encodes the rest as UTF-8; `%20` then maps back to `+` for form semantics. The WHATWG
 * `application/x-www-form-urlencoded` serializer (`UrlParams`) is deliberately not used here: it escapes `~` to `%7E`, which Flowin's token endpoint
 * rejects (verified live 2026-12-24: `%7E` returned 400 where a literal `~` minted a token).
 */
const formEncode = /*@__PURE__*/ (value: string | Redacted.Redacted): string =>
  Str.replaceAll('%20', '+')(encodeURIComponent(Redacted.isRedacted(value) ? Redacted.value(value) : value));

type CappedBody =
  | { readonly _tag: 'Text'; readonly text: string; readonly truncated: boolean }
  | { readonly _tag: 'Unreadable'; readonly cause: unknown };

const isTextBody = /*@__PURE__*/ Predicate.isTagged('Text');
const isUnreadableBody = /*@__PURE__*/ Predicate.isTagged('Unreadable');

const decoderBytes = /*@__PURE__*/ (bytes: Uint8Array, fatal: boolean): string => new TextDecoder('utf-8', { fatal }).decode(bytes);

/**
 * @description Reads a response body up to `maxBytes`, stopping the stream past it instead of buffering the whole body. `Text` reports whether the
 * body was cut short; a read or decode failure is `Unreadable`, and an interruption arriving from outside is propagated as one.
 */
const readCappedBody =
  /*@__PURE__*/
  Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse, maxBytes: number, fatal: boolean): Effect.fn.Return<CappedBody> {
    const chunks = yield* Ref.make<ReadonlyArray<Uint8Array>>([]);
    const total = yield* Ref.make(0);
    const truncated = yield* Ref.make(false);
    const stopAtCap = Effect.gen(function* () {
      yield* Ref.set(truncated, true);
      return yield* Effect.interrupt;
    });
    const read = response.stream.pipe(
      Stream.runForEach(chunk =>
        Effect.gen(function* () {
          const current = yield* Ref.get(total);
          if (current >= maxBytes) return yield* stopAtCap;
          const piece = chunk.length <= maxBytes - current ? chunk : chunk.subarray(0, maxBytes - current);
          yield* Ref.update(total, count => count + piece.length);
          yield* Ref.update(chunks, parts => [...parts, piece]);
          if (piece.length < chunk.length) return yield* stopAtCap;
          return;
        })
      )
    );
    const exit = yield* Effect.exit(read);
    if (Exit.isFailure(exit) && !(yield* Ref.get(truncated))) {
      return Cause.hasInterrupts(exit.cause) ? yield* Effect.interrupt : { _tag: 'Unreadable', cause: Cause.squash(exit.cause) };
    }
    const parts = yield* Ref.get(chunks);
    const byteCount = yield* Ref.get(total);
    const merged = new Uint8Array(byteCount);
    let offset = 0;
    for (const part of parts) {
      merged.set(part, offset);
      offset += part.length;
    }
    const wasTruncated = yield* Ref.get(truncated);
    // A truncated slice can end mid-multibyte-character, where fatal decoding would misreport an oversize body as unreadable; decode cut
    // slices lossily and let the caller classify by `truncated` first.
    const text = yield* Effect.try({
      try: () => decoderBytes(merged, fatal && !wasTruncated),
      catch: cause => (cause instanceof Error ? cause.message : 'undecodable response body'),
    }).pipe(Effect.exit);
    return Exit.isFailure(text)
      ? { _tag: 'Unreadable', cause: Cause.squash(text.cause) }
      : { _tag: 'Text', text: text.value, truncated: wasTruncated };
  });

const flowinTokenRequestCount = Metric.counter('flowin_token_request_count', {
  incremental: true,
  description: 'Counts the number of Flowin token requests made',
}).pipe(Metric.withConstantInput(1));

type MintedToken = { readonly token: Redacted.Redacted; readonly expiresAt: DateTime.DateTime };

type ParsedTokenResponse = { readonly access_token: string; readonly expires_in?: number | undefined };

/**
 * @description The bounded excerpt of a failed token response for its typed error, marked when cut short. A failed read yields an empty excerpt
 * rather than masking the status failure.
 */
const tokenErrorBody = /*@__PURE__*/ Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse): Effect.fn.Return<string> {
  const excerpt = yield* readCappedBody(response, MAX_TOKEN_ERROR_BODY_BYTES, false);
  return isTextBody(excerpt) ? (excerpt.truncated ? `${excerpt.text}${TOKEN_ERROR_TRUNCATED_MARKER}` : excerpt.text) : '';
});

/**
 * @description Reads and validates a 2xx token response body under the size cap, failing with the typed unreadable/invalid token errors.
 */
const parseTokenResponse = /*@__PURE__*/ Effect.fnUntraced(function* (
  response: HttpClientResponse.HttpClientResponse
): Effect.fn.Return<ParsedTokenResponse, CredentialsError> {
  const capped = yield* readCappedBody(response, MAX_TOKEN_RESPONSE_BYTES, true);
  if (isUnreadableBody(capped)) {
    return yield* new FlowinTokenResponseUnreadable({
      message: 'Unable to read the Flowin token response',
      status: response.status,
      cause: capped.cause,
    });
  }
  if (capped.truncated) {
    return yield* new FlowinTokenResponseInvalid({
      message: `The Flowin token response exceeds the maximum size of ${MAX_TOKEN_RESPONSE_BYTES} bytes`,
      status: response.status,
      cause: 'token response too large',
    });
  }
  return yield* decodeJsonText(capped.text).pipe(
    Effect.mapError(
      cause => new FlowinTokenResponseUnreadable({ message: 'Unable to read the Flowin token response', status: response.status, cause })
    ),
    Effect.flatMap(json =>
      decodeTokenResponse(json).pipe(
        Effect.mapError(
          cause =>
            new FlowinTokenResponseInvalid({
              message: 'The Flowin token response does not match the documented schema',
              status: response.status,
              cause,
            })
        )
      )
    )
  );
});

/**
 * @description Builds the token cache. The returned service posts the client-credentials grant through the captured {@link FlowinHttpClient}, reuses
 * the token until `refreshWindowMillis` before `expires_in`, and drops it when `invalidate` runs. Endpoint URLs and the request timeout are checked
 * here, so a plain-http non-localhost configuration fails the layer build with a `ConfigError` instead of leaking the secret later.
 */
export const makeClientCredentials = /*@__PURE__*/ (
  config: ClientCredentialsConfig
): Effect.Effect<CredentialsService, DistilledErrors.ConfigError, FlowinHttpClient> =>
  FlowinHttpClient.pipe(
    Effect.flatMap(client => {
      const apiBaseUrl = removeTrailingSlash(Str.trim(config.apiBaseUrl));
      const tokenUrl = config.tokenUrl === undefined ? `${apiBaseUrl}/oauth2/token` : Str.trim(config.tokenUrl);
      const requestTimeoutMillis = config.requestTimeoutMillis ?? DEFAULT_REQUEST_TIMEOUT_MS;
      const setupError = endpointUrlError('apiBaseUrl', apiBaseUrl).pipe(
        Option.orElse(() => endpointUrlError('tokenUrl', tokenUrl)),
        Option.orElse(() =>
          config.requestTimeoutMillis === undefined ? Option.none() : requestTimeoutError('requestTimeoutMillis', config.requestTimeoutMillis)
        )
      );
      if (Option.isSome(setupError)) {
        const configError = new DistilledErrors.ConfigError({ message: setupError.value });
        return Effect.fail(configError);
      }
      const refreshWindow = Duration.millis(config.refreshWindowMillis ?? TOKEN_REFRESH_WINDOW_MS);

      // Widened to `CredentialsError` so the cache timeout error (below) is in the mint's error union.
      const mint: Effect.Effect<MintedToken, CredentialsError> = Effect.gen(function* () {
        yield* Effect.logTrace(`Requesting token from ${tokenUrl}`);
        const request = HttpClientRequest.post(tokenUrl).pipe(
          HttpClientRequest.setHeader('Authorization', `Basic ${Base64.encode(`${formEncode(config.clientId)}:${formEncode(config.clientSecret)}`)}`),
          HttpClientRequest.bodyUrlParams({ grant_type: 'client_credentials' })
        );
        const response = yield* client.execute(request).pipe(
          Effect.track(flowinTokenRequestCount),
          Effect.mapError(
            cause => new FlowinTokenRequestNetworkError({ message: `Unable to request a Flowin access token: ${cause.message}`, cause })
          )
        );
        if (response.status < 200 || response.status >= 300) {
          const body = yield* tokenErrorBody(response);
          const detail = Str.isEmpty(body) ? '' : `: ${body}`;
          return yield* response.status >= 500 && response.status < 600
            ? new FlowinTokenRequestServerError({
                message: `Flowin failed the token request (${response.status})${detail}`,
                status: response.status,
                body,
              })
            : new FlowinTokenRequestRejected({
                message: `Flowin rejected the token request (${response.status})${detail}`,
                status: response.status,
                body,
              });
        }

        const parsed = yield* parseTokenResponse(response);

        return yield* DateTime.now.pipe(
          Effect.map(now => DateTime.add(now, { seconds: parsed.expires_in ?? 3600 })),
          Effect.map(expiresIn => ({ token: Redacted.make(parsed.access_token), expiresAt: expiresIn }))
        );
      });

      // Concurrent calls on a cold or stale cache share one mint. Core's token cache has no invalidation hook, so this mirrors its
      // poll-and-share cache (one mint at a time, waiting calls poll on their own timers and take over a dead mint) and adds
      // `invalidate` for the protocol's 401 retry.
      let cached: { readonly value: MintedToken; readonly refreshAt: number } | undefined;
      let minting: { readonly since: number; exit?: Exit.Exit<MintedToken, CredentialsError> } | undefined;
      const freshValueAt = (now: number): Option.Option<MintedToken> =>
        cached !== undefined && now < cached.refreshAt ? Option.some(cached.value) : Option.none();
      const takenOverAt = (now: number, mine: NonNullable<typeof minting>): boolean => now - mine.since >= MINT_TIMEOUT_MS + TAKEOVER_MARGIN_MS;
      const store = (value: MintedToken): MintedToken => {
        cached = { value, refreshAt: DateTime.subtractDuration(value.expiresAt, refreshWindow).pipe(DateTime.toEpochMillis) };
        return value;
      };
      const limited = Effect.timeoutOrElse(mint, {
        duration: Duration.millis(MINT_TIMEOUT_MS),
        orElse: () =>
          Effect.fail(
            new FlowinTokenRequestTimedOut({
              message: `The Flowin token request timed out after ${Duration.millis(MINT_TIMEOUT_MS).pipe(Duration.format)}`,
              timeoutMs: MINT_TIMEOUT_MS,
            })
          ),
      });
      const mintAndStore: Effect.Effect<MintedToken, CredentialsError> = Effect.gen(function* () {
        const mine: NonNullable<typeof minting> = { since: yield* Clock.currentTimeMillis };
        minting = mine;
        return yield* limited.pipe(
          Effect.map(value => (minting === mine ? store(value) : value)),
          Effect.onExit(exit =>
            Effect.sync(() => {
              if (minting === mine) minting = undefined;
              // An interrupted mint has no result to share: its waiters mint again.
              if (!Exit.hasInterrupts(exit)) mine.exit = exit;
            })
          )
        );
      });
      const waitFor = (mine: NonNullable<typeof minting>): Effect.Effect<MintedToken, CredentialsError> =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const fresh = freshValueAt(now);
          if (Option.isSome(fresh)) return fresh.value;
          if (mine.exit !== undefined) return yield* mine.exit;
          if (minting !== mine || takenOverAt(now, mine)) return yield* get;
          yield* Effect.sleep(POLL_MS);
          return yield* waitFor(mine);
        });
      const get: Effect.Effect<MintedToken, CredentialsError> = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const fresh = freshValueAt(now);
        if (Option.isSome(fresh)) return fresh.value;
        const currentMint = minting;
        if (currentMint !== undefined && !takenOverAt(now, currentMint)) return yield* waitFor(currentMint);
        return yield* mintAndStore;
      });
      return Effect.succeed({
        resolve: get.pipe(Effect.map(value => ({ token: value.token, apiBaseUrl }))),
        invalidate: Effect.sync(() => {
          cached = undefined;
        }),
        requestTimeoutMillis,
      });
    })
  );

/**
 * @description Layer that mints Flowin tokens from a client id, secret and client certificate, and provides the mutual-TLS {@link FlowinHttpClient}.
 * Tokens are cached per layer value: provide the same layer to every run to reuse its token.
 */
export const credentials = /*@__PURE__*/ (
  config: ClientCredentialsConfig & ClientCertificateConfig
): Layer.Layer<Credentials | FlowinHttpClient | HttpClient.HttpClient, DistilledErrors.ConfigError> => {
  const client = httpClient(config);
  return Layer.mergeAll(
    Layer.effect(Credentials, makeClientCredentials(config)),
    // The runtime's generic send path asks for `HttpClient.HttpClient`; it is the Flowin client, never an ambient one.
    Layer.effect(HttpClient.HttpClient, FlowinHttpClient)
  ).pipe(Layer.provideMerge(client));
};

const EnvConfig = /*@__PURE__*/ EffectConfig.all({
  clientId: /*@__PURE__*/ EffectConfig.option(/*@__PURE__*/ EffectConfig.String('FLOWIN_CLIENT_ID')),
  clientSecret: /*@__PURE__*/ EffectConfig.option(/*@__PURE__*/ EffectConfig.Redacted('FLOWIN_CLIENT_SECRET')),
  apiBaseUrl: /*@__PURE__*/ EffectConfig.option(/*@__PURE__*/ EffectConfig.String('FLOWIN_BASE_URL')),
  tokenUrl: /*@__PURE__*/ EffectConfig.option(/*@__PURE__*/ EffectConfig.String('FLOWIN_TOKEN_URL')),
  requestTimeoutMillis: /*@__PURE__*/ EffectConfig.option(/*@__PURE__*/ EffectConfig.String('FLOWIN_REQUEST_TIMEOUT_MS')),
  cert: /*@__PURE__*/ EffectConfig.option(/*@__PURE__*/ EffectConfig.Redacted('FLOWIN_CERT')),
  certKey: /*@__PURE__*/ EffectConfig.option(/*@__PURE__*/ EffectConfig.Redacted('FLOWIN_CERT_KEY')),
  ca: /*@__PURE__*/ EffectConfig.option(/*@__PURE__*/ EffectConfig.Redacted('FLOWIN_CERT_CA')),
  certPassphrase: /*@__PURE__*/ EffectConfig.option(/*@__PURE__*/ EffectConfig.Redacted('FLOWIN_CERT_PASSPHRASE')),
});

/**
 * @description Per-value overrides for the credential configuration, as the CLI's flags supply them. Every field is optional; an `undefined` field
 * falls back to the matching `FLOWIN_*` environment variable.
 */
export interface CredentialsOverrides {
  readonly clientId?: string | undefined;
  readonly clientSecret?: Redacted.Redacted | undefined;
  readonly apiBaseUrl?: string | undefined;
  readonly tokenUrl?: string | undefined;
  readonly requestTimeoutMillis?: number | undefined;
  readonly ca?: Redacted.Redacted | undefined;
  readonly cert?: Redacted.Redacted | undefined;
  readonly key?: Redacted.Redacted | undefined;
  readonly passphrase?: Redacted.Redacted | undefined;
}

/**
 * @description Merge `overrides` over the `FLOWIN_*` environment (read through the current `ConfigProvider`) and check the result. An override wins
 * over its environment variable, and an empty or whitespace-only value counts as missing on both sides. Fails with
 * {@link DistilledErrors.ConfigError} naming what is still missing or invalid.
 */
const pick = /*@__PURE__*/ <A>(override: Option.Option<A>, fromEnv: Option.Option<A>): Option.Option<A> => {
  const present = (value: A): boolean => {
    const text: unknown = Redacted.isRedacted(value) ? Redacted.value(value) : value;
    return typeof text === 'string' ? !Str.isEmpty(Str.trim(text)) : true;
  };
  return override.pipe(
    Option.filter(present),
    Option.orElse(() => Option.filter(fromEnv, present))
  );
};

const missingCertificateLabels = /*@__PURE__*/ (
  cert: Option.Option<Redacted.Redacted>,
  key: Option.Option<Redacted.Redacted>,
  ca: Option.Option<Redacted.Redacted>
): ReadonlyArray<string> => {
  const entries: ReadonlyArray<readonly [string, Option.Option<Redacted.Redacted>]> = [
    ['FLOWIN_CERT', cert],
    ['FLOWIN_CERT_KEY', key],
    ['FLOWIN_CERT_CA', ca],
  ];
  return Arr.map(
    Arr.filter(entries, ([, value]) => Option.isNone(value)),
    ([label]) => label
  );
};

/**
 * @description Checks the merged endpoint URLs and request timeout, resolving the timeout an override or the environment supplied.
 */
const validateResolvedEndpoints = /*@__PURE__*/ Effect.fnUntraced(function* (args: {
  readonly apiBaseUrl: string;
  readonly tokenUrl: string | undefined;
  readonly overrideTimeoutMillis: number | undefined;
  readonly envTimeoutRaw: Option.Option<string>;
}): Effect.fn.Return<Option.Option<number>, DistilledErrors.ConfigError> {
  const endpointError = endpointUrlError('FLOWIN_BASE_URL', args.apiBaseUrl).pipe(
    Option.orElse(() => (args.tokenUrl === undefined ? Option.none() : endpointUrlError('FLOWIN_TOKEN_URL', args.tokenUrl)))
  );
  if (Option.isSome(endpointError)) {
    return yield* new DistilledErrors.ConfigError({ message: endpointError.value });
  }
  const envTimeoutText = Option.getOrUndefined(args.envTimeoutRaw);
  const envTimeout = envTimeoutText === undefined || Str.isEmpty(Str.trim(envTimeoutText)) ? undefined : Number(Str.trim(envTimeoutText));
  const timeoutError =
    args.overrideTimeoutMillis !== undefined
      ? requestTimeoutError('requestTimeoutMillis', args.overrideTimeoutMillis)
      : envTimeout === undefined
        ? Option.none()
        : requestTimeoutError('FLOWIN_REQUEST_TIMEOUT_MS', envTimeout);
  if (Option.isSome(timeoutError)) {
    return yield* new DistilledErrors.ConfigError({ message: timeoutError.value });
  }
  return Option.fromUndefinedOr(args.overrideTimeoutMillis ?? envTimeout);
});

export const resolveCredentialsConfig = /*@__PURE__*/ Effect.fnUntraced(function* (
  overrides: CredentialsOverrides
): Effect.fn.Return<ClientCredentialsConfig & ClientCertificateConfig, DistilledErrors.ConfigError> {
  const env = yield* EnvConfig.pipe(
    Effect.mapError(cause => new DistilledErrors.ConfigError({ message: `Failed to read the Flowin configuration: ${cause.message}` }))
  );
  const clientId = pick(Option.fromUndefinedOr(overrides.clientId), env.clientId);
  const clientSecret = pick(Option.fromUndefinedOr(overrides.clientSecret), env.clientSecret);
  if (Option.isNone(clientId) || Option.isNone(clientSecret)) {
    return yield* new DistilledErrors.ConfigError({ message: 'FLOWIN_CLIENT_ID and FLOWIN_CLIENT_SECRET are both required' });
  }
  const ca = pick(Option.fromUndefinedOr(overrides.ca), env.ca);
  const cert = pick(Option.fromUndefinedOr(overrides.cert), env.cert);
  const key = pick(Option.fromUndefinedOr(overrides.key), env.certKey);
  const certificate = Option.all({ ca, cert, key });
  if (Option.isNone(certificate)) {
    const missing = missingCertificateLabels(cert, key, ca);
    return yield* new DistilledErrors.ConfigError({
      message: `Failed to read the Flowin configuration: Expected ${Arr.join(', ')(missing)} to be set`,
    });
  }
  const mergedBaseUrl = pick(Option.fromUndefinedOr(overrides.apiBaseUrl), env.apiBaseUrl);
  const apiBaseUrl = mergedBaseUrl.pipe(
    Option.getOrElse(() => DEFAULT_API_BASE_URL),
    Str.trim
  );
  const pickedTokenUrl = Option.getOrUndefined(pick(Option.fromUndefinedOr(overrides.tokenUrl), env.tokenUrl));
  const tokenUrl = pickedTokenUrl === undefined ? undefined : Str.trim(pickedTokenUrl);
  const resolvedTimeout = yield* validateResolvedEndpoints({
    apiBaseUrl,
    envTimeoutRaw: env.requestTimeoutMillis,
    overrideTimeoutMillis: overrides.requestTimeoutMillis,
    tokenUrl,
  });
  const passphrase = Option.getOrUndefined(pick(Option.fromUndefinedOr(overrides.passphrase), env.certPassphrase));
  return {
    clientId: clientId.value,
    clientSecret: clientSecret.value,
    apiBaseUrl,
    ...(tokenUrl === undefined ? {} : { tokenUrl }),
    ...(Option.isSome(resolvedTimeout) ? { requestTimeoutMillis: resolvedTimeout.value } : {}),
    ca: certificate.value.ca,
    cert: certificate.value.cert,
    key: certificate.value.key,
    ...(passphrase === undefined ? {} : { passphrase }),
  };
});

/**
 * @description Like {@link CredentialsFromEnv}, but each value in `overrides` wins over its `FLOWIN_*` environment variable. The CLI builds its layer
 * from this, with the overrides read from its flags.
 */
export const credentialsWithOverrides = /*@__PURE__*/ (
  overrides: CredentialsOverrides
): Layer.Layer<Credentials | FlowinHttpClient | HttpClient.HttpClient, DistilledErrors.ConfigError> =>
  Layer.unwrap(resolveCredentialsConfig(overrides).pipe(Effect.map(a => credentials(a))));

/**
 * @description Reads `FLOWIN_CLIENT_ID`, `FLOWIN_CLIENT_SECRET`, `FLOWIN_CERT`, `FLOWIN_CERT_KEY`, `FLOWIN_CERT_CA`, `FLOWIN_CERT_PASSPHRASE`,
 * `FLOWIN_BASE_URL`, `FLOWIN_TOKEN_URL` and `FLOWIN_REQUEST_TIMEOUT_MS` through `@distilled.cloud/core/config`, so a provided `ConfigProvider`
 * supplies them. They are read and checked once, when the layer is built, and the client certificate is presented on every request.
 */
export const CredentialsFromEnv: Layer.Layer<Credentials | FlowinHttpClient | HttpClient.HttpClient, DistilledErrors.ConfigError> =
  /*@__PURE__*/ credentialsWithOverrides({});
