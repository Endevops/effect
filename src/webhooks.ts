import type * as Signature from 'effect/crypto/Signature';

import * as Digest from 'effect/crypto/Digest';
import * as Mac from 'effect/crypto/Mac';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import { Base64 } from 'effect/encoding';
import * as HttpClientRequest from 'effect/http/HttpClientRequest';
import * as Jwk from 'effect/jose/Jwk';
import * as Jwt from 'effect/jose/Jwt';
import * as Schema from 'effect/Schema';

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
 *   import { Signature, SecureRandom } from 'effect/crypto';
 *   import { Digest } from 'effect/crypto';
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
import { FlowinWebhookPayloadParseError, FlowinWebhookSignatureError } from './errors.ts';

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

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const signatureError = (message: string, cause?: unknown) => new FlowinWebhookSignatureError({ message, ...(cause === undefined ? {} : { cause }) });

export type RsaJwk = { readonly kty: 'RSA'; readonly n: string; readonly e: string };

const isRsaJwk = (value: unknown): value is RsaJwk =>
  isRecord(value) && value['kty'] === 'RSA' && typeof value['n'] === 'string' && typeof value['e'] === 'string';

/**
 * @description The RSA key with the requested `kid` from a plain JWKS array or a JSON:API `{ data: [...] }` envelope.
 */
const readRsaJwk = (json: unknown, kid: string): RsaJwk | undefined => {
  const data = isRecord(json) ? json['data'] : undefined;
  const entries = Array.isArray(json) ? json : Array.isArray(data) ? data : [];
  return entries.find((entry): entry is RsaJwk => isRecord(entry) && entry['kid'] === kid && isRsaJwk(entry));
};

/**
 * @description The public key named by the JWT `kid`, read through the mutual-TLS client so the keys endpoint presents the same certificate as the
 * API.
 */
const fetchSigningKey: (keysUrl: string, kid: string) => Effect.Effect<Jwk.PublicKey, FlowinWebhookSignatureError, FlowinHttpClient> = Effect.fn(
  'FlowinWebhooks.fetchSigningKey'
)(function* (keysUrl: string, kid: string) {
  const client = yield* FlowinHttpClient;
  const request = HttpClientRequest.get(keysUrl).pipe(HttpClientRequest.setHeader('accept', 'application/vnd.api+json'));
  const response = yield* client
    .execute(request)
    .pipe(Effect.mapError(cause => signatureError(`Unable to fetch Flowin webhook signing keys: ${cause.message}`, cause)));
  if (response.status < 200 || response.status >= 300) {
    return yield* signatureError(`Flowin rejected the webhook signing keys request (${response.status})`);
  }
  const json = yield* response.json.pipe(Effect.mapError(cause => signatureError('Unable to read the Flowin webhook signing keys response', cause)));
  const jwk = readRsaJwk(json, kid);
  if (jwk === undefined) return yield* signatureError(`No RSA Flowin signing key has the kid ${kid}`);
  return yield* Jwk.importPublic(jwk, 'RS512').pipe(
    Effect.mapError(cause => signatureError('The Flowin signing key is not a valid RSA public key', cause))
  );
});

/**
 * @description The key id from the protected header. Reading it is only for key selection; `Jwt.verify` authenticates the header below.
 */
const readKeyId: (token: string) => Effect.Effect<string, FlowinWebhookSignatureError> = Effect.fn('FlowinWebhooks.readKeyId')(function* (
  token: string
) {
  const unverified = yield* Jwt.decodeUnverified(token).pipe(
    Effect.mapError(cause => signatureError('Signature header is not a compact JWT', cause))
  );
  if (unverified.protectedHeader.alg !== 'RS512') return yield* signatureError('Flowin webhook JWT must use RS512');
  const kid = unverified.protectedHeader.kid;
  if (kid === undefined || kid === '') return yield* signatureError('Flowin webhook JWT has no key id');
  return kid;
});

const checkOptions = (options: VerifySignatureOptions): FlowinWebhookSignatureError | undefined => {
  const { signature, toleranceSeconds = DEFAULT_WEBHOOK_TOLERANCE_SECONDS } = options;
  if (signature === null || signature === undefined || signature.trim() === '') return signatureError('Signature header is required');
  if (!Number.isFinite(toleranceSeconds) || toleranceSeconds < 0) return signatureError('Webhook tolerance must be a non-negative number');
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
  const invalid = checkOptions(options);
  if (invalid !== undefined) return yield* invalid;
  const { signature, applicationId, issuer, keysUrl = DEFAULT_WEBHOOK_KEYS_URL, toleranceSeconds = DEFAULT_WEBHOOK_TOLERANCE_SECONDS } = options;
  const token = String(signature ?? '').trim();
  const kid = yield* readKeyId(token);

  const key = yield* fetchSigningKey(keysUrl, kid);
  const verified = yield* Jwt.verify(Claims, token, key, {
    issuer,
    audience: applicationId,
    clockTolerance: Duration.seconds(toleranceSeconds),
    requiredClaims: ['iat', 'exp', 'jti'],
  }).pipe(Effect.mapError(cause => signatureError(`Flowin webhook JWT verification failed: ${cause.message}`, cause)));

  const issuedAt = verified.registeredClaims.iat;
  if (issuedAt !== undefined && issuedAt > Math.floor(Date.now() / 1000) + toleranceSeconds) {
    return yield* signatureError('Flowin webhook was issued in the future');
  }

  const digest = yield* Effect.flatMap(Digest.Digest, service => service.digest(Digest.sha512, payloadBytes(options.payload)));
  if (!Mac.timingSafeEqual(encoder.encode(Base64.encode(digest)), encoder.encode(verified.claims.digest))) {
    return yield* signatureError('Flowin webhook body digest does not match the payload');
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
  const json = yield* Effect.try({
    try: () => JSON.parse(decoder.decode(payloadBytes(options.payload))),
    catch: cause => new FlowinWebhookPayloadParseError({ message: 'Unable to parse the Flowin webhook payload as JSON', cause }),
  });
  const data = isRecord(json) ? json['data'] : undefined;
  if (!isRecord(data) || typeof data['type'] !== 'string') {
    return yield* new FlowinWebhookPayloadParseError({ message: 'Flowin webhook payload must be an object with a string data.type' });
  }
  return json as WebhookEvent;
});
