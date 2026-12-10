import type { HttpClientRequest } from 'effect/http';

import { vi, expect, it, layer } from '@effect/vitest';
import { Effect, Layer, Result, Schema } from 'effect';
import { Digest, SecureRandom, Signature } from 'effect/crypto';
import * as ErrorReporter from 'effect/ErrorReporter';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { TestClock } from 'effect/testing';
import { createHash, createSign, generateKeyPairSync } from 'node:crypto';

import { FlowinHttpClient } from './credentials.ts';
import * as Flowin from './index.ts';

interface Recorded {
  readonly url: string;
  readonly method: string;
  readonly headers: HttpClientRequest.HttpClientRequest['headers'];
}

const keysUrl = 'https://keys.test/webhooks/keys';
const applicationId = 'app-1';
const issuer = 'https://keys.test';
// A fixed instant: `beforeEach` pins the system time and `TestClock` to it, so no fixture reads the wall clock.
const now = 1_800_000_000;
const toJson = (value: unknown): string => Effect.runSync(Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown))(value));
const body = toJson({ data: { id: 'event-1', type: 'eInvoicing.inbound.documents.new' } });

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'key-1', use: 'sig', alg: 'RS512', status: 'ACTIVE' };

let calls: Array<Recorded> = [];

interface Reply {
  readonly status: number;
  readonly body: string;
}

const respond = vi.fn<() => Reply>(() => ({ status: 200, body: toJson({ data: [jwk] }) }));

const TestHttp = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request: HttpClientRequest.HttpClientRequest) =>
    Effect.sync(() => {
      calls.push({ url: request.url, method: request.method, headers: request.headers });
      const reply = respond();
      return HttpClientResponse.fromWeb(
        request,
        new Response(reply.body, { status: reply.status, headers: { 'content-type': 'application/vnd.api+json' } })
      );
    })
  )
);

const TestFlowinClient = Layer.effect(FlowinHttpClient, HttpClient.HttpClient).pipe(Layer.provide(TestHttp));

// The module ships no crypto implementation, so the test supplies the real WebCrypto services.
const TestCrypto = Layer.mergeAll(Signature.layerWebCrypto, Digest.layerWebCrypto).pipe(Layer.provide(SecureRandom.layerWebCrypto));

const TestFlowin = Layer.mergeAll(TestFlowinClient, TestCrypto);

const encode = (value: unknown) => Buffer.from(toJson(value)).toString('base64url');

const signature = (
  payload = body,
  options: { readonly header?: Record<string, unknown>; readonly claims?: Record<string, unknown>; readonly key?: typeof privateKey } = {}
) => {
  const header = encode({ alg: 'RS512', kid: 'key-1', ...options.header });
  const claims = encode({
    aud: applicationId,
    iss: issuer,
    iat: now,
    exp: now + 60,
    jti: 'delivery-1',
    digest: createHash('sha512').update(payload).digest('base64'),
    ...options.claims,
  });
  const signed = `${header}.${claims}`;
  const key = options.key ?? privateKey;
  return `${signed}.${createSign('RSA-SHA512').update(signed).sign(key).toString('base64url')}`;
};

const verify = (overrides: Partial<Flowin.Webhooks.ConstructEventOptions> = {}) =>
  Effect.gen(function* () {
    // `@effect/vitest` starts a TestClock at epoch 0; JWT expiry checks need the real timestamp.
    yield* TestClock.setTime(now * 1000);
    return yield* Flowin.Webhooks.constructEvent({ payload: body, signature: signature(), applicationId, issuer, keysUrl, ...overrides });
  });

layer(TestFlowin, { buildPerTest: true })('flowin webhooks', it => {
  it.beforeEach(() => {
    calls = [];
    vi.resetAllMocks();
    vi.setSystemTime(now * 1000);
    respond.mockImplementation(() => ({ status: 200, body: toJson({ data: [jwk] }) }));
  });

  it.effect('verifies the JWT against the signing key and returns the typed event', () =>
    Effect.gen(function* () {
      const event = yield* verify();
      expect(event.data?.type).toBe('eInvoicing.inbound.documents.new');
      expect(calls).toHaveLength(1);
      expect(calls[0]?.url).toBe(keysUrl);
      expect(calls[0]?.headers['accept']).toBe('application/vnd.api+json');
    })
  );

  it.effect('rejects a body whose digest does not match the signed one', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ payload: `${body} ` }));
      expect(error._tag).toBe('FlowinWebhookBodyDigestMismatch');
      expect(ErrorReporter.getAttributes(error)).toEqual({ eventId: 'delivery-1' });
    })
  );

  it.effect('rejects a JWT signed by another key', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ signature: signature(body, { key: other.privateKey }) }));
      expect(error._tag).toBe('FlowinWebhookSignatureRejected');
      expect(ErrorReporter.getAttributes(error)).toEqual({ issuer, applicationId });
    })
  );

  it.effect('rejects a wrong audience, issuer or expired delivery', () =>
    Effect.gen(function* () {
      const bad = [
        signature(body, { claims: { aud: 'someone-else' } }),
        signature(body, { claims: { iss: 'somewhere-else' } }),
        signature(body, { claims: { exp: 1 } }),
      ];
      for (const value of bad) {
        const result = yield* Effect.result(verify({ signature: value }));
        expect(Result.isFailure(result)).toBe(true);
        if (Result.isFailure(result)) expect(result.failure._tag).toBe('FlowinWebhookSignatureRejected');
      }
    })
  );

  it.effect('rejects an algorithm other than RS512 without fetching keys', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ signature: signature(body, { header: { alg: 'RS256' } }) }));
      expect(error._tag).toBe('FlowinWebhookSignatureAlgorithmUnsupported');
      expect(ErrorReporter.getAttributes(error)).toEqual({ alg: 'RS256' });
      expect(calls).toHaveLength(0);
    })
  );

  it.effect('rejects a verified body that has no data.type', () =>
    Effect.gen(function* () {
      const payload = toJson({ data: {} });
      const error = yield* Effect.flip(verify({ payload, signature: signature(payload) }));
      expect(error._tag).toBe('FlowinWebhookPayloadParseError');
    })
  );

  it.effect('names a missing signature header', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ signature: undefined }));
      expect(error._tag).toBe('FlowinWebhookSignatureMissing');
    })
  );

  it.effect('reports the kid when no signing key matches it', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ signature: signature(body, { header: { kid: 'other' } }) }));
      expect(error._tag).toBe('FlowinWebhookSigningKeyNotFound');
      expect(ErrorReporter.getAttributes(error)).toEqual({ kid: 'other', keysUrl });
      expect(calls).toHaveLength(1);
    })
  );

  it.effect('reports when the delivery is dated in the future', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(verify({ signature: signature(body, { claims: { iat: now + 600 } }) }));
      expect(error._tag).toBe('FlowinWebhookSignatureIssuedInFuture');
      expect(ErrorReporter.getAttributes(error)).toEqual({ issuedAt: now + 600, toleranceSeconds: 30 });
    })
  );

  it.effect('fails when the keys endpoint cannot be read', () =>
    Effect.gen(function* () {
      respond.mockImplementation(() => ({ status: 503, body: '' }));
      const error = yield* Effect.flip(verify());
      expect(error._tag).toBe('FlowinWebhookSignatureKeysUnavailable');
      expect(ErrorReporter.getAttributes(error)).toEqual({ keysUrl, status: 503 });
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

it('generates a runtime schema for every webhook event', () => {
  for (const event of eventNames) {
    expect(Flowin.webhookPayloadSchema(event)).toBeDefined();
  }
});

it.effect('decodes a delivery body with the event schema', () =>
  Effect.gen(function* () {
    const decode = Schema.decodeUnknownEffect(Flowin.webhookPayloadSchema('eInvoicing.inbound.documents.new'));
    // The spec keys the webhook as `...documents.new` but its payload enum says `...document.new`; the schema follows the payload.
    const event = yield* decode({ data: { id: 'event-1', type: 'eInvoicing.inbound.document.new' } });
    expect(event.data?.id).toBe('event-1');
    expect(event.data?.type).toBe('eInvoicing.inbound.document.new');
    const error = yield* Effect.flip(decode('not an event'));
    expect(error._tag).toBe('SchemaError');
  })
);
