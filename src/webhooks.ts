import type * as Signature from 'effect/crypto/Signature';

import * as Array from 'effect/Array';
import * as Clock from 'effect/Clock';
import * as Digest from 'effect/crypto/Digest';
import * as Mac from 'effect/crypto/Mac';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import { Base64 } from 'effect/encoding';
import * as HttpClientRequest from 'effect/http/HttpClientRequest';
import * as Jwk from 'effect/jose/Jwk';
import * as Jwt from 'effect/jose/Jwt';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Record from 'effect/Record';
import * as Schema from 'effect/Schema';
import * as Str from 'effect/String';

import type { FlowinWebhookSignatureError } from './errors.ts';
/**
 * @description Flowin webhook verification -- hand-written.
 *
 * Flowin signs every delivery with an RS512 JWT in the `Signature` header. The JWT header carries the signing key id; the payload carries the
 * application id, issuer, issue/expiry times, a unique id and the Base64 SHA-512 digest of the raw body. The public keys come from Flowin's webhooks
 * keys endpoint over the same mutual-TLS client the API uses. Effect's `jose` module verifies the JWT; this module supplies Flowin's key source and
 * body digest check.
 *
 * The module ships no crypto implementation: verification requires `Signature.Signature` and `Digest.Digest` from the caller, next to the
 * {@link FlowinHttpClient} it reads the signing keys with.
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
 *     applicationId: myApplicationId,
 *     issuer: myIssuer,
 *   }).pipe(Effect.provide(crypto));
 *   if (event.data?.type === 'eInvoicing.inbound.documents.new') event.data.id;
 *   ```;
 */
import type { WebhookEvent } from './services/webhook_events.ts';

import { FlowinHttpClient } from './credentials.ts';
import {
  FlowinWebhookPayloadParseError,
  FlowinWebhookBodyDigestMismatch,
  FlowinWebhookSignatureAlgorithmUnsupported,
  FlowinWebhookSignatureIssuedInFuture,
  FlowinWebhookSignatureKeyIdMissing,
  FlowinWebhookSignatureKeysUnavailable,
  FlowinWebhookSignatureMalformed,
  FlowinWebhookSignatureMissing,
  FlowinWebhookSignatureRejected,
  FlowinWebhookSigningKeyInvalid,
  FlowinWebhookSigningKeyNotFound,
  FlowinWebhookToleranceInvalid,
} from './errors.ts';

/**
 * @description Where Flowin publishes the public keys that sign webhook deliveries.
 */
export const DEFAULT_WEBHOOK_KEYS_URL = 'https://wmskey.api.wolterskluwer.cloud/webhooks/keys';

/**
 * @description Allowed drift, in seconds, between the JWT timestamps and the clock of the receiver.
 */
export const DEFAULT_WEBHOOK_TOLERANCE_SECONDS = 30;

const encoder = /*@__PURE__*/ new TextEncoder();
const decoder = /*@__PURE__*/ new TextDecoder('utf-8', { fatal: true });
const Claims = /*@__PURE__*/ Schema.Struct({ digest: Schema.String });

/**
 * @description What verifying a delivery requires besides {@link FlowinHttpClient}: the crypto services the caller provides.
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
   * @description Application id from the Developer Portal, checked against the JWT `aud` claim.
   */
  readonly applicationId: string;
  /**
   * @description Expected JWT `iss` claim.
   */
  readonly issuer: string;
  /**
   * @description Signing keys endpoint. Defaults to {@link DEFAULT_WEBHOOK_KEYS_URL}.
   */
  readonly keysUrl?: string;
  /**
   * @description Maximum drift in seconds for `iat`, `exp` and `nbf`. Pass `0` for tests or offline reprocessing.
   */
  readonly toleranceSeconds?: number;
}

export interface ConstructEventOptions extends VerifySignatureOptions {}

const payloadBytes = (payload: WebhookPayload): Uint8Array =>
  typeof payload === 'string' ? encoder.encode(payload) : payload instanceof ArrayBuffer ? new Uint8Array(payload) : payload;

/**
 * @description A field of a JSON object, or `undefined` when the value is not one or lacks the key. `Record.get` keeps the read total.
 */
const readField = (value: unknown, key: string): unknown => (Predicate.isObject(value) ? Option.getOrUndefined(Record.get(value, key)) : undefined);

export type RsaJwk = { readonly kty: 'RSA'; readonly n: string; readonly e: string };

const isRsaJwk = (value: unknown): value is RsaJwk =>
  readField(value, 'kty') === 'RSA' && typeof readField(value, 'n') === 'string' && typeof readField(value, 'e') === 'string';

/**
 * @description The RSA key with the requested `kid` from a plain JWKS array or a JSON:API `{ data: [...] }` envelope.
 */
const readRsaJwk = (json: unknown, kid: string): RsaJwk | undefined => {
  const data = readField(json, 'data');
  const entries: ReadonlyArray<unknown> = Array.isArray(json) ? json : Array.isArray(data) ? data : [];
  return Option.getOrUndefined(Array.findFirst(entries, (entry): entry is RsaJwk => readField(entry, 'kid') === kid && isRsaJwk(entry)));
};

/**
 * @description The public key named by the JWT `kid`, read through the mutual-TLS client so the keys endpoint presents the same certificate as the
 * API.
 */
const fetchSigningKey = Effect.fn('FlowinWebhooks.fetchSigningKey')(function* (
  keysUrl: string,
  kid: string
): Effect.fn.Return<Jwk.PublicKey, FlowinWebhookSignatureError, FlowinHttpClient> {
  const client = yield* FlowinHttpClient;
  const request = HttpClientRequest.get(keysUrl).pipe(HttpClientRequest.setHeader('accept', 'application/vnd.api+json'));
  const response = yield* client
    .execute(request)
    .pipe(
      Effect.mapError(
        cause =>
          new FlowinWebhookSignatureKeysUnavailable({ message: `Unable to fetch Flowin webhook signing keys: ${cause.message}`, keysUrl, cause })
      )
    );
  if (response.status < 200 || response.status >= 300) {
    return yield* new FlowinWebhookSignatureKeysUnavailable({
      message: `Flowin rejected the webhook signing keys request (${response.status})`,
      keysUrl,
      status: response.status,
    });
  }
  const json = yield* response.json.pipe(
    Effect.mapError(
      cause =>
        new FlowinWebhookSignatureKeysUnavailable({
          message: 'Unable to read the Flowin webhook signing keys response',
          keysUrl,
          status: response.status,
          cause,
        })
    )
  );
  const jwk = readRsaJwk(json, kid);
  if (jwk === undefined) {
    return yield* new FlowinWebhookSigningKeyNotFound({ message: `No RSA Flowin signing key has the kid ${kid}`, kid, keysUrl });
  }
  return yield* Jwk.importPublic(jwk, 'RS512').pipe(
    Effect.mapError(cause => new FlowinWebhookSigningKeyInvalid({ message: 'The Flowin signing key is not a valid RSA public key', kid, cause }))
  );
});

/**
 * @description The key id from the protected header. Reading it is only for key selection; `Jwt.verify` authenticates the header below.
 */
const readKeyId = Effect.fn('FlowinWebhooks.readKeyId')(function* (token: string): Effect.fn.Return<string, FlowinWebhookSignatureError> {
  const unverified = yield* Jwt.decodeUnverified(token).pipe(
    Effect.mapError(cause => new FlowinWebhookSignatureMalformed({ message: 'Signature header is not a compact JWT', cause }))
  );
  const alg = unverified.protectedHeader.alg;
  if (alg !== 'RS512') {
    return yield* new FlowinWebhookSignatureAlgorithmUnsupported({ message: `Flowin webhook JWT must use RS512, got ${alg}`, alg });
  }
  const kid = unverified.protectedHeader.kid;
  if (kid === undefined || kid === '') {
    return yield* new FlowinWebhookSignatureKeyIdMissing({ message: 'Flowin webhook JWT has no key id' });
  }
  return kid;
});

const invalidOptions = (options: VerifySignatureOptions): FlowinWebhookSignatureError | undefined => {
  const { signature, toleranceSeconds = DEFAULT_WEBHOOK_TOLERANCE_SECONDS } = options;
  if (signature === null || signature === undefined || Str.trim(signature) === '') {
    return new FlowinWebhookSignatureMissing({ message: 'Signature header is required' });
  }
  if (!Number.isFinite(toleranceSeconds) || toleranceSeconds < 0) {
    return new FlowinWebhookToleranceInvalid({ message: 'Webhook tolerance must be a non-negative number', toleranceSeconds });
  }
  return undefined;
};

/**
 * @description Fails unless the delivery carries a valid RS512 JWT, signed by Flowin's current key, for this application, with a body digest that
 * matches the raw payload. Replay protection is left to the caller through the JWT `jti` claim.
 */
export const verifySignature: (
  options: VerifySignatureOptions
) => Effect.Effect<void, FlowinWebhookSignatureError, FlowinHttpClient | WebhookCrypto> = Effect.fn('FlowinWebhooks.verifySignature')(function* (
  options: VerifySignatureOptions
) {
  const invalid = invalidOptions(options);
  if (invalid !== undefined) return yield* invalid;
  const { signature, applicationId, issuer, keysUrl = DEFAULT_WEBHOOK_KEYS_URL, toleranceSeconds = DEFAULT_WEBHOOK_TOLERANCE_SECONDS } = options;
  const token = Str.trim(signature ?? '');
  const kid = yield* readKeyId(token);

  const key = yield* fetchSigningKey(keysUrl, kid);
  const verified = yield* Jwt.verify(Claims, token, key, {
    issuer,
    audience: applicationId,
    clockTolerance: Duration.seconds(toleranceSeconds),
    requiredClaims: ['iat', 'exp', 'jti'],
  }).pipe(
    Effect.mapError(
      cause =>
        new FlowinWebhookSignatureRejected({ message: `Flowin webhook JWT verification failed: ${cause.message}`, issuer, applicationId, cause })
    )
  );

  const issuedAt = verified.registeredClaims.iat;
  const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
  if (issuedAt !== undefined && issuedAt > now + toleranceSeconds) {
    return yield* new FlowinWebhookSignatureIssuedInFuture({ message: 'Flowin webhook was issued in the future', issuedAt, toleranceSeconds });
  }

  const digest = yield* Effect.flatMap(Digest.Digest, service => service.digest(Digest.sha512, payloadBytes(options.payload)));
  if (!Mac.timingSafeEqual(encoder.encode(Base64.encode(digest)), encoder.encode(verified.claims.digest))) {
    const eventId = verified.registeredClaims.jti;
    return yield* new FlowinWebhookBodyDigestMismatch({
      message: 'Flowin webhook body digest does not match the payload',
      ...(eventId === undefined ? {} : { eventId }),
    });
  }
});

/**
 * @description Verifies the delivery, then parses its body as a webhook event. The payload is typed from the spec, not decoded: the envelope check is
 * the only runtime check on the body itself.
 */
export const constructEvent: (
  options: ConstructEventOptions
) => Effect.Effect<WebhookEvent, FlowinWebhookSignatureError | FlowinWebhookPayloadParseError, FlowinHttpClient | WebhookCrypto> = Effect.fn(
  'FlowinWebhooks.constructEvent'
)(function* (options: ConstructEventOptions) {
  yield* verifySignature(options);
  const json = yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown))(decoder.decode(payloadBytes(options.payload))).pipe(
    Effect.mapError(cause => new FlowinWebhookPayloadParseError({ message: 'Unable to parse the Flowin webhook payload as JSON', cause }))
  );
  if (typeof readField(readField(json, 'data'), 'type') !== 'string') {
    return yield* new FlowinWebhookPayloadParseError({ message: 'Flowin webhook payload must be an object with a string data.type' });
  }
  return json as WebhookEvent;
});
