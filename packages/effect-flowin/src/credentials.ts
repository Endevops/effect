/**
 * @description Flowin credentials -- hand-written.
 *
 * Flowin authenticates with an OAuth2 client-credentials token sent as `Authorization: Bearer <token>`. The `Credentials` service holds an _effect_
 * that resolves the current credentials on every request (the protocol resolves it per request on the calling fiber), so a token minted here is
 * reused until just before the server expiry.
 */

import * as EffectConfig from '@distilled.cloud/core/config';
import * as DistilledErrors from '@distilled.cloud/core/errors';
import * as DistilledTokenCache from '@distilled.cloud/core/token-cache';
import * as NodeHttpClient from '@effect/platform-node/NodeHttpClient';
import * as Arr from 'effect/Array';
import * as Context from 'effect/Context';
import * as DateTime from 'effect/DateTime';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import * as Base64 from 'effect/encoding/Base64';
import * as HttpClient from 'effect/http/HttpClient';
import * as HttpClientRequest from 'effect/http/HttpClientRequest';
import * as Layer from 'effect/Layer';
import * as Metric from 'effect/Metric';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Redacted from 'effect/Redacted';
import * as Schema from 'effect/Schema';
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
 * @description The OAuth2 token response the client reads. Only the access token and its lifetime are used.
 */
const TokenResponse = Schema.Struct({ access_token: Schema.NonEmptyString, expires_in: Schema.optional(Schema.Finite) });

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
 * @description Resolves the current credentials on every request. The layer reads and checks what it is given when it is built, so this effect fails
 * only when the token request it makes at run time fails, with {@link CredentialsError}.
 */
export class Credentials
  extends /*@__PURE__*/ Context.Service<Credentials, Effect.Effect<Config, CredentialsError>>()('@endevops/effect-flowin/credentials') {}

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
export const httpClient = (certificate: ClientCertificateConfig): Layer.Layer<FlowinHttpClient> =>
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
}

const removeTrailingSlash = /*@__PURE__*/ Str.replace(/\/+$/, '');
const decodeTokenResponse = Schema.decodeEffect(Schema.Json.pipe(Schema.decodeTo(TokenResponse)), {
  errors: 'all',
  ...(import.meta.env.DEV ? { reportInput: true } : undefined),
});

const flowinTokenRequestCount = Metric.counter('flowin_token_request_count', {
  incremental: true,
  description: 'Counts the number of Flowin token requests made',
}).pipe(Metric.withConstantInput(1));

/**
 * @description Builds the token cache. The returned effect posts the client-credentials grant through the captured {@link FlowinHttpClient} and
 * reuses the token until `refreshWindowMillis` before `expires_in`.
 */
export const makeClientCredentials = (
  config: ClientCredentialsConfig
): Effect.Effect<Effect.Effect<Config, CredentialsError>, never, FlowinHttpClient> =>
  FlowinHttpClient.pipe(
    Effect.map(client => {
      const apiBaseUrl = removeTrailingSlash(config.apiBaseUrl);
      const tokenUrl = config.tokenUrl ?? `${apiBaseUrl}/oauth2/token`;
      const refreshWindow = Duration.millis(config.refreshWindowMillis ?? TOKEN_REFRESH_WINDOW_MS);

      // Widened to `CredentialsError` so `refreshing`'s timeout error (below) is in the mint's error union.
      const mint: Effect.Effect<{ readonly token: Redacted.Redacted; readonly expiresAt: DateTime.DateTime }, CredentialsError> = Effect.gen(
        function* () {
          yield* Effect.logTrace(`Requesting token from ${tokenUrl}`);
          const request = HttpClientRequest.post(tokenUrl).pipe(
            HttpClientRequest.setHeader('Authorization', `Basic ${Base64.encode(`${config.clientId}:${Redacted.value(config.clientSecret)}`)}`),
            HttpClientRequest.bodyUrlParams({ grant_type: 'client_credentials' })
          );
          const response = yield* client.execute(request).pipe(
            Effect.track(flowinTokenRequestCount),
            Effect.mapError(
              cause => new FlowinTokenRequestNetworkError({ message: `Unable to request a Flowin access token: ${cause.message}`, cause })
            )
          );
          if (response.status < 200 || response.status >= 300) {
            // Best-effort body for the error; a failed read must not mask the status failure.
            const body = yield* response.text.pipe(Effect.orElseSucceed(() => ''));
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

          const parsed = yield* response.json.pipe(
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

          return yield* DateTime.now.pipe(
            Effect.map(now => DateTime.add(now, { seconds: parsed.expires_in ?? 3600 })),
            Effect.map(expiresIn => ({ token: Redacted.make(parsed.access_token), expiresAt: expiresIn }))
          );
        }
      );

      // Concurrent calls on a cold or stale cache share one mint (core `refreshing`).
      return DistilledTokenCache.refreshing(
        mint,
        cached => {
          const expiresAt = cached.expiresAt.pipe(DateTime.subtractDuration(refreshWindow), DateTime.toEpochMillis);
          return expiresAt;
        },
        {
          onTimeout: timeoutMs =>
            new FlowinTokenRequestTimedOut({
              message: `The Flowin token request timed out after ${Duration.millis(timeoutMs).pipe(Duration.format)}`,
              timeoutMs,
            }),
        }
      ).pipe(Effect.map(cached => ({ token: cached.token, apiBaseUrl })));
    })
  );

/**
 * @description Layer that mints Flowin tokens from a client id, secret and client certificate, and provides the mutual-TLS {@link FlowinHttpClient}.
 * Tokens are cached per layer value: provide the same layer to every run to reuse its token.
 */
export const credentials = (
  config: ClientCredentialsConfig & ClientCertificateConfig
): Layer.Layer<Credentials | FlowinHttpClient | HttpClient.HttpClient> => {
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
  apiBaseUrl: /*@__PURE__*/ EffectConfig.String('FLOWIN_BASE_URL').pipe(EffectConfig.withDefault(DEFAULT_API_BASE_URL)),
  tokenUrl: /*@__PURE__*/ EffectConfig.option(/*@__PURE__*/ EffectConfig.String('FLOWIN_TOKEN_URL')),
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
  readonly ca?: Redacted.Redacted | undefined;
  readonly cert?: Redacted.Redacted | undefined;
  readonly key?: Redacted.Redacted | undefined;
  readonly passphrase?: Redacted.Redacted | undefined;
}

/**
 * @description Merge `overrides` over the `FLOWIN_*` environment (read through the current `ConfigProvider`) and check the result. An override wins
 * over its environment variable. Fails with {@link DistilledErrors.ConfigError} naming what is still missing.
 */
const pick = <A>(override: Option.Option<A>, fromEnv: Option.Option<A>): Option.Option<A> => {
  const present = (value: A): boolean =>
    typeof value === 'string' ? value !== '' : Redacted.isRedacted(value) ? Redacted.value(value) !== '' : true;
  return override.pipe(
    Option.filter(present),
    Option.orElse(() => Option.filter(fromEnv, present))
  );
};

const missingCertificateLabels = (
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

export const resolveCredentialsConfig = (
  overrides: CredentialsOverrides
): Effect.Effect<ClientCredentialsConfig & ClientCertificateConfig, DistilledErrors.ConfigError> =>
  Effect.gen(function* () {
    const env = yield* EnvConfig.pipe(
      Effect.mapError(cause => new DistilledErrors.ConfigError({ message: `Failed to read the Flowin configuration: ${cause.message}` }))
    );
    const clientId = pick(Option.fromUndefinedOr(overrides.clientId), env.clientId);
    const clientSecret = pick(Option.fromUndefinedOr(overrides.clientSecret), env.clientSecret);
    if (Option.isNone(clientId) || Option.isNone(clientSecret)) {
      return yield* new DistilledErrors.ConfigError({ message: 'FLOWIN_CLIENT_ID and FLOWIN_CLIENT_SECRET are both required' });
    }
    const ca = Option.getOrUndefined(pick(Option.fromUndefinedOr(overrides.ca), env.ca));
    const cert = Option.getOrUndefined(pick(Option.fromUndefinedOr(overrides.cert), env.cert));
    const key = Option.getOrUndefined(pick(Option.fromUndefinedOr(overrides.key), env.certKey));
    const missing = missingCertificateLabels(Option.fromUndefinedOr(cert), Option.fromUndefinedOr(key), Option.fromUndefinedOr(ca));
    if (missing.length > 0) {
      return yield* new DistilledErrors.ConfigError({
        message: `Failed to read the Flowin configuration: Expected ${Arr.join(', ')(missing)} to be set`,
      });
    }
    const tokenUrl = Option.getOrUndefined(pick(Option.fromUndefinedOr(overrides.tokenUrl), env.tokenUrl));
    const passphrase = Option.getOrUndefined(pick(Option.fromUndefinedOr(overrides.passphrase), env.certPassphrase));
    return {
      clientId: clientId.value,
      clientSecret: clientSecret.value,
      apiBaseUrl: (overrides.apiBaseUrl === '' ? undefined : overrides.apiBaseUrl) ?? env.apiBaseUrl,
      ...(tokenUrl === undefined ? {} : { tokenUrl }),
      ca: ca!,
      cert: cert!,
      key: key!,
      ...(passphrase === undefined ? {} : { passphrase }),
    };
  });

/**
 * @description Like {@link CredentialsFromEnv}, but each value in `overrides` wins over its `FLOWIN_*` environment variable. The CLI builds its layer
 * from this, with the overrides read from its flags.
 */
export const credentialsWithOverrides = (
  overrides: CredentialsOverrides
): Layer.Layer<Credentials | FlowinHttpClient | HttpClient.HttpClient, DistilledErrors.ConfigError> =>
  Layer.unwrap(resolveCredentialsConfig(overrides).pipe(Effect.map(a => credentials(a))));

/**
 * @description Reads `FLOWIN_CLIENT_ID`, `FLOWIN_CLIENT_SECRET`, `FLOWIN_CERT`, `FLOWIN_CERT_KEY`, `FLOWIN_CERT_CA`, `FLOWIN_CERT_PASSPHRASE`,
 * `FLOWIN_BASE_URL` and `FLOWIN_TOKEN_URL` through `@distilled.cloud/core/config`, so a provided `ConfigProvider` supplies them. They are read and
 * checked once, when the layer is built, and the client certificate is presented on every request.
 */
export const CredentialsFromEnv: Layer.Layer<Credentials | FlowinHttpClient | HttpClient.HttpClient, DistilledErrors.ConfigError> =
  /*@__PURE__*/ credentialsWithOverrides({});
