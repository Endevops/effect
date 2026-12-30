/**
 * @description Flowin webhook verification -- hand-written.
 *
 * The rules are Invoicify's `FlowinWebhookService`, which runs them against real deliveries: the `Signature` header is an RS512 JWT whose `iss` is
 * {@link DEFAULT_WEBHOOK_ISSUER}, whose `exp` and `iss` claims are required and whose `digest` claim is the Base64 SHA-512 of the raw body. The
 * audience is not checked, and neither are `iat` or clock skew. The signing keys are the JWKS that {@link DEFAULT_WEBHOOK_KEYS_URL} serves, selected
 * by the token's `kid`, cached, and refetched once when a `kid` is unknown.
 *
 * This module ships no crypto implementation and no key cache: verification requires `Signature.Signature` and `Digest.Digest`, and the `Jwks`
 * service that {@link webhookKeys} provides.
 *
 * @example
 *   ```ts
 *   import { Digest, SecureRandom, Signature } from 'effect/crypto';
 *   import * as Flowin from '@endevops/effect-flowin';
 *
 *   const crypto = Layer.mergeAll(Signature.layerWebCrypto, Digest.layerWebCrypto).pipe(Layer.provide(SecureRandom.layerWebCrypto));
 *
 *   const event = yield * Flowin.Webhooks.constructEvent({
 *     payload: yield * request.text,
 *     signature: request.headers.get('signature'),
 *   }).pipe(Effect.provide(Layer.merge(crypto, Flowin.Webhooks.webhookKeys())));
 *   if (event.data?.type === 'eInvoicing.inbound.documents.new') event.data.id;
 *   ```;
 */

import type * as Signature from 'effect/crypto/Signature';
import type * as HttpClient from 'effect/http/HttpClient';

import * as Digest from 'effect/crypto/Digest';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import * as Base64 from 'effect/encoding/Base64';
import * as JoseError from 'effect/jose/JoseError';
import * as Jwks from 'effect/jose/Jwks';
import * as Jwt from 'effect/jose/Jwt';
import * as Layer from 'effect/Layer';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import * as Str from 'effect/String';

import type { FlowinWebhookSignatureError } from './errors.ts';
import type { WebhookEvent } from './services/webhook_events.ts';

import { endpointUrlError } from './credentials.ts';
import {
  ConfigError,
  FlowinWebhookPayloadParseError,
  FlowinWebhookSignatureAlgorithmUnsupported,
  FlowinWebhookSignatureKeyIdMissing,
  FlowinWebhookSignatureKeysUnavailable,
  FlowinWebhookSignatureMalformed,
  FlowinWebhookSignatureMissing,
  FlowinWebhookSignatureRejected,
  FlowinWebhookBodyDigestMismatch,
  FlowinWebhookSigningKeyNotFound,
} from './errors.ts';
import { WebhookEventSchema } from './services/webhook_events.ts';

/**
 * @description Where Flowin publishes the public keys that sign webhook deliveries.
 */
export const DEFAULT_WEBHOOK_KEYS_URL = 'https://wmskey.api.wolterskluwer.cloud/webhooks/keys';

/**
 * @description The `iss` every Flowin webhook JWT must carry.
 */
export const DEFAULT_WEBHOOK_ISSUER = 'https://wmskey.api.wolterskluwer.cloud';

/**
 * @description The only algorithm Flowin signs webhook deliveries with.
 */
export const WEBHOOK_SIGNING_ALGORITHM = 'RS512';

/**
 * @description How long a fetched key set is used before it is fetched again.
 */
export const DEFAULT_WEBHOOK_KEYS_TTL: Duration.Input = '1 day';

/**
 * @description No cooldown between key-set fetches: Flowin rotates keys and expects an unknown `kid` to refetch at once rather than wait out a
 * window.
 */
export const DEFAULT_WEBHOOK_KEYS_COOLDOWN: Duration.Input = Duration.zero;

const encoder = /*@__PURE__*/ new TextEncoder();
const decoder = /*@__PURE__*/ new TextDecoder('utf-8', { fatal: true });
const Claims = /*@__PURE__*/ Schema.Struct({ digest: Schema.String });

/**
 * @description What verifying a delivery requires besides {@link webhookKeys}: the crypto services the caller provides.
 */
export type WebhookCrypto = Signature.Signature | Digest.Digest;

/**
 * @description The raw delivery body. Parsing or reserializing it before verification invalidates the digest.
 */
export type WebhookPayload = string | Uint8Array | ArrayBuffer;

export interface VerifySignatureOptions {
  readonly payload: WebhookPayload;
  /**
   * @description Value of the `Signature` header, exactly as Flowin sent it.
   */
  readonly signature: string | null | undefined;
  /**
   * @description Expected JWT `iss` claim. Defaults to {@link DEFAULT_WEBHOOK_ISSUER}.
   */
  readonly issuer?: string;
  /**
   * @description Signing keys endpoint, reported on key failures. The keys themselves come from the `Jwks` service {@link webhookKeys} provides.
   */
  readonly keysUrl?: string;
}

export interface ConstructEventOptions extends VerifySignatureOptions {}

const isHttpsUrl = (url: string): boolean => {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * @description The key set {@link verifySignature} resolves signing keys from: Flowin's JWKS, cached for {@link DEFAULT_WEBHOOK_KEYS_TTL} and
 * refetched when a `kid` is unknown. The URL must be `https:` — including on localhost, because `Jwks.makeRemote` accepts only `https:` URLs — and
 * any other URL fails the layer build with a `ConfigError`, the same failure the base and token URLs get.
 */
export const webhookKeys = (
  options: { readonly url?: string; readonly timeToLive?: Duration.Input; readonly cooldown?: Duration.Input } = {}
): Layer.Layer<Jwks.Jwks, JoseError.JoseError | ConfigError, HttpClient.HttpClient> => {
  const url = options.url ?? DEFAULT_WEBHOOK_KEYS_URL;
  const urlError = endpointUrlError('webhook keys url', url);
  const httpsError = Option.isSome(urlError) ? urlError : isHttpsUrl(url) ? Option.none() : Option.some(`webhook keys url must use https: ${url}`);
  if (Option.isSome(httpsError)) {
    const configError = new ConfigError({ message: httpsError.value });
    return Effect.fail(configError).pipe(Layer.effect(Jwks.Jwks));
  }
  return Layer.effect(Jwks.Jwks)(
    Jwks.makeRemote({ cooldown: options.cooldown ?? DEFAULT_WEBHOOK_KEYS_COOLDOWN, timeToLive: options.timeToLive ?? DEFAULT_WEBHOOK_KEYS_TTL, url })
  );
};

const payloadBytes = (payload: WebhookPayload): Uint8Array =>
  Predicate.isString(payload) ? encoder.encode(payload) : payload instanceof ArrayBuffer ? new Uint8Array(payload) : payload;

const isKeyNotFoundReason = /*@__PURE__*/ Predicate.isTagged('KeyNotFound');
const isKeySetUnavailableReason = /*@__PURE__*/ Predicate.isTagged('KeySetUnavailable');

/**
 * @description Maps a `Jwt.verifyWithKeySet` failure onto the delivery error it represents.
 */
const verifyError = (
  cause: Jwt.JwtError,
  context: { readonly issuer: string; readonly keysUrl: string; readonly kid: string }
): FlowinWebhookSignatureError => {
  const reason = JoseError.isJoseError(cause) ? cause.reason : undefined;
  if (isKeyNotFoundReason(reason)) {
    return new FlowinWebhookSigningKeyNotFound({
      message: `No Flowin signing key has the kid ${context.kid}`,
      kid: context.kid,
      keysUrl: context.keysUrl,
    });
  }
  if (isKeySetUnavailableReason(reason)) {
    return new FlowinWebhookSignatureKeysUnavailable({
      message: `Unable to read the Flowin webhook signing keys: ${cause.message}`,
      keysUrl: context.keysUrl,
      cause,
    });
  }
  return new FlowinWebhookSignatureRejected({ message: `Flowin webhook JWT verification failed: ${cause.message}`, issuer: context.issuer, cause });
};

/**
 * @description Fails unless the delivery carries a valid RS512 JWT, signed by Flowin's current key, for Flowin, with a `digest` claim that matches
 * the raw payload. Replay protection is left to the caller through the JWT `jti` claim, which this module does not require.
 */
export const verifySignature = /*@__PURE__*/ Effect.fn('FlowinWebhooks.verifySignature')(function* (
  options: VerifySignatureOptions
): Effect.fn.Return<void, FlowinWebhookSignatureError, Jwks.Jwks | WebhookCrypto> {
  const { signature, issuer = DEFAULT_WEBHOOK_ISSUER, keysUrl = DEFAULT_WEBHOOK_KEYS_URL } = options;
  if (Predicate.isNullish(signature) || Str.isEmpty(Str.trim(signature))) {
    return yield* new FlowinWebhookSignatureMissing({ message: 'Flowin webhook signature header is missing' });
  }
  const token = Str.trim(signature);

  // Only key selection reads the unauthenticated header; `Jwt.verifyWithKeySet` authenticates it below.
  const unverified = yield* Jwt.decodeUnverified(token).pipe(
    Effect.mapError(cause => new FlowinWebhookSignatureMalformed({ message: 'Flowin webhook signature is not a valid JWT', cause }))
  );
  const alg = unverified.protectedHeader.alg;
  if (alg !== WEBHOOK_SIGNING_ALGORITHM) {
    return yield* new FlowinWebhookSignatureAlgorithmUnsupported({
      message: `Flowin webhook signature uses ${alg}, not ${WEBHOOK_SIGNING_ALGORITHM}`,
      alg,
    });
  }
  const kid = unverified.protectedHeader.kid;
  if (Predicate.isUndefined(kid) || Str.isEmpty(kid)) {
    return yield* new FlowinWebhookSignatureKeyIdMissing({ message: 'Flowin webhook signature is missing its key id' });
  }

  const verified = yield* Jwt.verifyWithKeySet(Claims, token, {
    algorithms: [WEBHOOK_SIGNING_ALGORITHM],
    issuer,
    requiredClaims: ['exp', 'iss'],
  }).pipe(Effect.mapError(cause => verifyError(cause, { issuer, keysUrl, kid })));

  const digest = yield* Effect.flatMap(Digest.Digest, service => service.digest(Digest.sha512, payloadBytes(options.payload)));
  if (verified.claims.digest !== Base64.encode(digest)) {
    const eventId = verified.registeredClaims.jti;
    return yield* new FlowinWebhookBodyDigestMismatch({
      message: 'Flowin webhook digest does not match the request body',
      ...(Predicate.isUndefined(eventId) ? {} : { eventId }),
    });
  }
});

const decodeWebhookEvent = /*@__PURE__*/ Schema.decodeEffect(/*@__PURE__*/ Schema.fromJsonString(WebhookEventSchema));

/**
 * @description Verifies the delivery, then decodes its body against {@link WebhookEventSchema}, the union of every event Flowin delivers, so an
 * unknown or malformed payload fails here instead of reaching the handler as a cast.
 */
export const constructEvent = /*@__PURE__*/ Effect.fn('FlowinWebhooks.constructEvent')(function* (
  options: ConstructEventOptions
): Effect.fn.Return<WebhookEvent, FlowinWebhookSignatureError | FlowinWebhookPayloadParseError, Jwks.Jwks | WebhookCrypto> {
  yield* verifySignature(options);
  return yield* decodeWebhookEvent(decoder.decode(payloadBytes(options.payload))).pipe(
    Effect.mapError(cause => new FlowinWebhookPayloadParseError({ message: 'Flowin webhook payload does not match a webhook event schema', cause }))
  );
});
