import type * as HttpClientRequest from 'effect/http/HttpClientRequest';

import { vi, expect, it, layer } from '@effect/vitest';
import * as Digest from 'effect/crypto/Digest';
import * as SecureRandom from 'effect/crypto/SecureRandom';
import * as Signature from 'effect/crypto/Signature';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import * as ErrorReporter from 'effect/ErrorReporter';
import * as HttpClient from 'effect/http/HttpClient';
import * as HttpClientResponse from 'effect/http/HttpClientResponse';
import * as Jwks from 'effect/jose/Jwks';
import * as Layer from 'effect/Layer';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as TestClock from 'effect/testing/TestClock';
import { createHash, createSign, generateKeyPairSync } from 'node:crypto';

import * as Flowin from './index.ts';

interface Recorded {
  readonly url: string;
  readonly method: string;
  readonly headers: HttpClientRequest.HttpClientRequest['headers'];
}

const keysUrl = 'https://keys.test/webhooks/keys';
const issuer = 'https://keys.test';
// A fixed instant: `beforeEach` pins the system time and `TestClock` to it, so no fixture reads the wall clock.
const now = 1_800_000_000;
// oxlint-disable-next-line effecttsgo/schema-sync -- signature() builds JWT segments synchronously with node:crypto; fixture text is encoded where it is built
const encodeUnknownJson = Schema.encodeUnknownSync(Schema.fromJsonString(Schema.Unknown));
// The spec keys the webhook as `...documents.new` but its payload enum, and its example, say `...document.new`.
const body = encodeUnknownJson({ data: { id: 'event-1', type: 'eInvoicing.inbound.document.new' } });

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'key-1', use: 'sig', alg: 'RS512', status: 'ACTIVE' };

let calls: Array<Recorded> = [];

// One guard per tag the tests assert, so no assertion builds a predicate.
const isSignatureMissing = Predicate.isTagged('FlowinWebhookSignatureMissing');
const isSignatureRejected = Predicate.isTagged('FlowinWebhookSignatureRejected');
const isAlgorithmUnsupported = Predicate.isTagged('FlowinWebhookSignatureAlgorithmUnsupported');
const isSigningKeyNotFound = Predicate.isTagged('FlowinWebhookSigningKeyNotFound');
const isKeysUnavailable = Predicate.isTagged('FlowinWebhookSignatureKeysUnavailable');
const isBodyDigestMismatch = Predicate.isTagged('FlowinWebhookBodyDigestMismatch');
const isPayloadParseError = Predicate.isTagged('FlowinWebhookPayloadParseError');
const isSchemaError = Predicate.isTagged('SchemaError');

interface Reply {
  readonly status: number;
  readonly body: string;
}

const respond = vi.fn<() => Reply>(() => ({ status: 200, body: encodeUnknownJson({ keys: [jwk] }) }));

const TestHttp = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request: HttpClientRequest.HttpClientRequest) =>
    Effect.sync(() => {
      calls.push({ url: request.url, method: request.method, headers: request.headers });
      const reply = respond();
      return HttpClientResponse.fromWeb(request, new Response(reply.body, { status: reply.status, headers: { 'content-type': 'application/json' } }));
    })
  )
);

// The SDK ships neither the key set nor the crypto: the test builds both from the real implementations.
const TestKeys = Layer.effect(Jwks.Jwks)(Jwks.makeRemote({ cooldown: Duration.zero, url: keysUrl })).pipe(Layer.provide(TestHttp));

const TestCrypto = Layer.mergeAll(Signature.layerWebCrypto, Digest.layerWebCrypto).pipe(Layer.provide(SecureRandom.layerWebCrypto));

const TestWebhooks = Layer.mergeAll(TestKeys, TestCrypto);

const signature = (
  payload = body,
  options: { readonly header?: Record<string, unknown>; readonly claims?: Record<string, unknown>; readonly key?: typeof privateKey } = {}
) => {
  const header = Buffer.from(encodeUnknownJson({ alg: 'RS512', kid: 'key-1', ...options.header })).toString('base64url');
  const claims = Buffer.from(
    encodeUnknownJson({
      aud: 'application-1',
      iss: issuer,
      iat: now,
      exp: now + 60,
      jti: 'delivery-1',
      digest: createHash('sha512').update(payload).digest('base64'),
      ...options.claims,
    })
  ).toString('base64url');
  const signed = `${header}.${claims}`;
  const key = options.key ?? privateKey;
  return `${signed}.${createSign('RSA-SHA512').update(signed).sign(key).toString('base64url')}`;
};

const verify = Effect.fnUntraced(function* (overrides: Partial<Flowin.Webhooks.ConstructEventOptions> = {}) {
  // `@effect/vitest` starts a TestClock at epoch 0; JWT expiry checks need the real timestamp.
  yield* TestClock.setTime(now * 1000);
  return yield* Flowin.Webhooks.constructEvent({ payload: body, signature: signature(), issuer, keysUrl, ...overrides });
});

layer(TestWebhooks, { buildPerTest: true })('flowin webhooks', it => {
  it.beforeEach(() => {
    calls = [];
    vi.resetAllMocks();
    vi.setSystemTime(now * 1000);
    respond.mockImplementation(() => ({ status: 200, body: encodeUnknownJson({ keys: [jwk] }) }));
  });

  it.effect('verifies the JWT against the signing key and returns the typed event', () =>
    Effect.gen(function* () {
      const event = yield* verify();
      expect(event.data?.type).toBe('eInvoicing.inbound.document.new');
      expect(calls).toHaveLength(1);
      expect(calls[0]?.url).toBe(keysUrl);
      expect(calls[0]?.headers['accept']).toBe('application/json');
    })
  );

  it.effect('rejects a body whose digest does not match the signed one', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ payload: `${body} ` }));
      expect(isBodyDigestMismatch(error)).toBe(true);
      expect(ErrorReporter.getAttributes(error)).toEqual({ eventId: 'delivery-1' });
    })
  );

  it.effect('rejects a JWT signed by another key', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ signature: signature(body, { key: other.privateKey }) }));
      expect(isSignatureRejected(error)).toBe(true);
      expect(ErrorReporter.getAttributes(error)).toEqual({ issuer });
    })
  );

  it.effect('rejects a wrong issuer or an expired delivery', () =>
    Effect.gen(function* () {
      const bad = [signature(body, { claims: { iss: 'somewhere-else' } }), signature(body, { claims: { exp: 1 } })];
      for (const value of bad) {
        const result = yield* Effect.result(verify({ signature: value }));
        expect(Result.isFailure(result)).toBe(true);
        if (Result.isFailure(result)) expect(isSignatureRejected(result.failure)).toBe(true);
      }
    })
  );

  // Flowin's rules check `iss`, `exp` and `digest`; the audience is not part of them.
  it.effect('ignores the audience claim', () =>
    Effect.gen(function* () {
      const event = yield* verify({ signature: signature(body, { claims: { aud: 'another-application' } }) });
      expect(event.data?.id).toBe('event-1');
    })
  );

  it.effect('rejects an algorithm other than RS512 without fetching keys', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ signature: signature(body, { header: { alg: 'RS256' } }) }));
      expect(isAlgorithmUnsupported(error)).toBe(true);
      expect(ErrorReporter.getAttributes(error)).toEqual({ alg: 'RS256' });
      expect(calls).toHaveLength(0);
    })
  );

  it.effect('rejects a payload that matches no event schema', () =>
    Effect.gen(function* () {
      const payload = encodeUnknownJson({ data: { id: 'event-1', type: 'eInvoicing.unknown.event' } });
      const error = yield* Effect.flip(verify({ payload, signature: signature(payload) }));
      expect(isPayloadParseError(error)).toBe(true);
    })
  );

  it.effect('rejects a verified body that has no data.type', () =>
    Effect.gen(function* () {
      const payload = encodeUnknownJson({ data: {} });
      const error = yield* Effect.flip(verify({ payload, signature: signature(payload) }));
      expect(isPayloadParseError(error)).toBe(true);
    })
  );

  it.effect('names a missing signature header', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ signature: undefined }));
      expect(isSignatureMissing(error)).toBe(true);
    })
  );

  it.effect('reports the kid when no signing key matches it', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ signature: signature(body, { header: { kid: 'other' } }) }));
      expect(isSigningKeyNotFound(error)).toBe(true);
      expect(ErrorReporter.getAttributes(error)).toEqual({ kid: 'other', keysUrl });
      // The first resolve fetches the set; a key it lacks refetches at once when the set was already cached.
      expect(calls).toHaveLength(1);
    })
  );

  it.effect('fails when the keys endpoint cannot be read', () =>
    Effect.gen(function* () {
      respond.mockImplementation(() => ({ status: 503, body: '' }));
      const error = yield* Effect.flip(verify());
      expect(isKeysUnavailable(error)).toBe(true);
      expect(ErrorReporter.getAttributes(error)).toEqual({ keysUrl });
    })
  );

  it.effect('rejects plain-http keys urls at layer build, localhost included', () =>
    Effect.gen(function* () {
      const error = yield* Layer.build(Flowin.Webhooks.webhookKeys({ url: 'http://example.com/keys' })).pipe(
        Effect.provide(TestHttp),
        Effect.scoped,
        Effect.flip
      );
      expect(error).toMatchObject({ _tag: 'ConfigError', message: expect.stringContaining('https') });

      // http on localhost gets the base/token URLs' ConfigError too, not Jwks.makeRemote's JoseError.
      const localError = yield* Layer.build(Flowin.Webhooks.webhookKeys({ url: 'http://127.0.0.1:9/keys' })).pipe(
        Effect.provide(TestHttp),
        Effect.scoped,
        Effect.flip
      );
      expect(localError).toMatchObject({ _tag: 'ConfigError', message: expect.stringContaining('https') });

      const built = yield* Layer.build(Flowin.Webhooks.webhookKeys({ url: 'https://127.0.0.1:9/keys' })).pipe(
        Effect.provide(TestHttp),
        Effect.scoped
      );
      expect(built).toBeDefined();
    })
  );
});

const eventNames: ReadonlyArray<Flowin.WebhookEventType> = [
  'eInvoicing.inbound.document.business.status.new',
  'eInvoicing.inbound.document.business.status.technical.status.new',
  'eInvoicing.inbound.document.rejected',
  'eInvoicing.inbound.documents.new',
  'eInvoicing.outbound.document.business.status.new',
  'eInvoicing.outbound.document.technical.status.new',
  'eInvoicing.peppol.registrations.updated',
  'eInvoicing.reporting.status.new',
  'eInvoicing.supplier.enrollment.updated',
  'eInvoicing.supplier.kyc.rejected',
  'eInvoicing.supplier.onboarded',
];

it.effect('generates a runtime schema for every webhook event', () =>
  Effect.sync(() => {
    for (const event of eventNames) {
      expect(Flowin.webhookPayloadSchema(event)).toBeDefined();
    }
  })
);

it.effect('decodes a delivery body with the event schema', () =>
  Effect.gen(function* () {
    const decode = Schema.decodeUnknownEffect(Flowin.webhookPayloadSchema('eInvoicing.inbound.documents.new'));
    // The spec keys the webhook as `...documents.new` but its payload enum says `...document.new`; the schema follows the payload.
    const event = yield* decode({ data: { id: 'event-1', type: 'eInvoicing.inbound.document.new' } });
    expect(event.data?.id).toBe('event-1');
    expect(event.data?.type).toBe('eInvoicing.inbound.document.new');
    const error = yield* Effect.flip(decode('not an event'));
    expect(isSchemaError(error)).toBe(true);
  })
);
