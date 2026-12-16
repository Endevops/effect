import type { Policy } from '@distilled.cloud/core/retry';
import type * as HttpClientRequest from 'effect/http/HttpClientRequest';

import { isTransientError } from '@distilled.cloud/core/category';
import { describe, expect, it, layer, vi } from '@effect/vitest';
import * as Arr from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as HttpClient from 'effect/http/HttpClient';
import * as HttpClientResponse from 'effect/http/HttpClientResponse';
import * as UrlParams from 'effect/http/UrlParams';
import * as Layer from 'effect/Layer';
import * as Redacted from 'effect/Redacted';
import * as Schema from 'effect/Schema';

import * as Flowin from './index.ts';

interface Recorded {
  readonly url: string;
  readonly method: string;
  readonly headers: HttpClientRequest.HttpClientRequest['headers'];
  readonly query: string;
  readonly body: string | undefined;
}

interface Reply {
  readonly status: number;
  readonly body?: string;
  readonly contentType?: string;
}

const apiBaseUrl = 'https://flowin.test/einvoicing';
const tokenUrl = `${apiBaseUrl}/oauth2/token`;
const referenceHeader = 'flowin-integrator-document-reference';

// oxlint-disable-next-line effecttsgo/schema-sync -- the scripted handlers and module fixtures are synchronous by contract
const json = Schema.encodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

const tokenReply: Reply = { status: 200, contentType: 'application/json', body: json({ access_token: 'token-1', expires_in: 3600 }) };

let calls: Array<Recorded> = [];

const respond = vi.fn<() => Reply>(() => ({ status: 500 }));

const TestHttp = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request: HttpClientRequest.HttpClientRequest) =>
    Effect.sync(() => {
      const body = request.body as { readonly text?: string };
      const recorded: Recorded = {
        body: body.text,
        headers: request.headers,
        method: request.method,
        query: UrlParams.toString(request.urlParams),
        url: request.url,
      };
      calls.push(recorded);
      const reply = respond();
      const init: ResponseInit =
        reply.contentType !== undefined && reply.contentType !== ''
          ? { headers: { 'content-type': reply.contentType }, status: reply.status }
          : { status: reply.status };
      return HttpClientResponse.fromWeb(request, reply.body === undefined ? new Response(undefined, init) : new Response(reply.body, init));
    })
  )
);

const TestFlowinClient = Layer.effect(Flowin.FlowinHttpClient, HttpClient.HttpClient).pipe(Layer.provide(TestHttp));

const TestCredentials = Layer.effect(
  Flowin.Credentials,
  Flowin.makeClientCredentials({ apiBaseUrl, clientId: 'client', clientSecret: Redacted.make('secret') })
).pipe(Layer.provide(TestFlowinClient));

const TestFlowin = Layer.mergeAll(TestHttp, TestFlowinClient, TestCredentials);

const apiCalls = (): Array<Recorded> => Arr.filter(calls, call => call.url !== tokenUrl);
const tokenCalls = (): Array<Recorded> => Arr.filter(calls, call => call.url === tokenUrl);

const errorReply: Reply = {
  status: 503,
  contentType: 'application/vnd.api+json',
  body: json({ errors: [{ code: 'unavailable', detail: 'try again later' }] }),
};

/**
 * @description A caller policy with no delay, so retry counts run under the test clock.
 */
const bounded = (maxRetries: number): Policy => ({
  while: (error: unknown) => isTransientError(error),
  backoff: { baseMs: 0, factor: 1, capMs: 0, maxRetries },
});

const script = (api: (attempt: number) => Reply): void => {
  let attempt = 0;
  respond.mockImplementation(() => {
    const last = calls.at(-1);
    return last?.url === tokenUrl ? tokenReply : api(attempt++);
  });
};

layer(TestFlowin, { buildPerTest: true })('flowin retry classification', it => {
  it.beforeEach(() => {
    calls = [];
    vi.resetAllMocks();
  });

  it.effect('sends a mutating Peppol create exactly once by default on an ambiguous 5xx', () =>
    Effect.gen(function* () {
      script(() => errorReply);

      const error = yield* Effect.flip(Flowin.createPeppolOutboundInvoice({ supplierId: 'supplier-1', body: '<Invoice/>' }));

      expect(error).toMatchObject({ _tag: 'ServiceUnavailable' });
      expect(apiCalls()).toHaveLength(1);
    })
  );

  it.effect('sends a mutating create with no dedupe field exactly once by default', () =>
    Effect.gen(function* () {
      script(() => errorReply);

      const error = yield* Effect.flip(Flowin.createSupplier({}));

      expect(error).toMatchObject({ _tag: 'ServiceUnavailable' });
      expect(apiCalls()).toHaveLength(1);
    })
  );

  it.effect('keeps an auto-filled integrator reference identical across caller-policy retries', () =>
    Effect.gen(function* () {
      script(attempt => (attempt < 2 ? errorReply : { status: 202, contentType: 'application/vnd.api+json', body: json({ data: {} }) }));

      const result = yield* Flowin.createPeppolOutboundInvoice({ supplierId: 'supplier-1', body: '<Invoice/>' }).pipe(
        Flowin.Retry.policy(bounded(2))
      );

      expect(result).toBeDefined();
      const sent = apiCalls();
      expect(sent).toHaveLength(3);
      const references = Arr.map(sent, call => call.headers[referenceHeader]);
      expect(new Set(references).size).toBe(1);
      expect(references[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    })
  );

  it.effect('preserves a caller-supplied integrator reference across retries', () =>
    Effect.gen(function* () {
      script(attempt => (attempt < 1 ? errorReply : { status: 202, contentType: 'application/vnd.api+json', body: json({ data: {} }) }));

      yield* Flowin.createPeppolOutboundInvoice({
        supplierId: 'supplier-1',
        body: '<Invoice/>',
        integratorDocumentReference: 'invoice-2026-001',
      }).pipe(Flowin.Retry.policy(bounded(2)));

      expect(Arr.map(apiCalls(), call => call.headers[referenceHeader])).toEqual(['invoice-2026-001', 'invoice-2026-001']);
    })
  );

  it.effect('retries a mutating create under a caller policy, up to its limit', () =>
    Effect.gen(function* () {
      script(() => errorReply);

      const error = yield* Effect.flip(Flowin.createSupplier({}).pipe(Flowin.Retry.policy(bounded(1))));

      expect(error).toMatchObject({ _tag: 'ServiceUnavailable' });
      expect(apiCalls()).toHaveLength(2);
    })
  );

  it.effect('does not multiply sends when minting the token fails transiently', () =>
    Effect.gen(function* () {
      let tokenAttempts = 0;
      respond.mockImplementation(() => {
        const last = calls.at(-1);
        if (last?.url !== tokenUrl) {
          return { status: 202, contentType: 'application/vnd.api+json', body: json({ data: {} }) };
        }
        return tokenAttempts++ === 0 ? errorReply : tokenReply;
      });

      const result = yield* Flowin.createPeppolOutboundInvoice({ supplierId: 'supplier-1', body: '<Invoice/>' }).pipe(
        Flowin.Retry.policy(bounded(2))
      );

      expect(result).toBeDefined();
      expect(tokenCalls()).toHaveLength(2);
      expect(apiCalls()).toHaveLength(1);
    })
  );

  it.effect('sends nothing and stops after one token request by default when minting fails with 5xx', () =>
    Effect.gen(function* () {
      respond.mockImplementation(() => errorReply);

      const error = yield* Effect.flip(Flowin.createPeppolOutboundInvoice({ supplierId: 'supplier-1', body: '<Invoice/>' }));

      expect(error).toBeInstanceOf(Flowin.FlowinTokenRequestServerError);
      expect(tokenCalls()).toHaveLength(1);
      expect(apiCalls()).toHaveLength(0);
    })
  );
});

// The default read policy sleeps between attempts, so these run on the live clock (outside the
// layer scope, whose `it` has no `live`); each provides the scripted layers for its own run.
describe('flowin retry defaults on the live clock', () => {
  it.beforeEach(() => {
    calls = [];
    vi.resetAllMocks();
  });

  it.live('retries a read by default up to the bounded default limit', () =>
    Effect.gen(function* () {
      script(() => errorReply);

      const error = yield* Effect.flip(Flowin.listSuppliers({}).pipe(Effect.provide(TestFlowin)));

      expect(error).toMatchObject({ _tag: 'ServiceUnavailable' });
      expect(apiCalls()).toHaveLength(3);
    })
  );

  it.live('retries a transient token-mint failure on a read by default, without sending', () =>
    Effect.gen(function* () {
      respond.mockImplementation(() => errorReply);

      const error = yield* Effect.flip(Flowin.listSuppliers({}).pipe(Effect.provide(TestFlowin)));

      expect(error).toBeInstanceOf(Flowin.FlowinTokenRequestServerError);
      expect(tokenCalls()).toHaveLength(3);
      expect(apiCalls()).toHaveLength(0);
    })
  );

  it.live('treats a POST customer search as a read by default', () =>
    Effect.gen(function* () {
      script(() => errorReply);

      const error = yield* Effect.flip(
        Flowin.createPeppolCustomerSearch({ data: { type: 'peppolCustomerSearch', attributes: { customerReference: '0208:0123456789' } } }).pipe(
          Effect.provide(TestFlowin)
        )
      );

      expect(error).toBeDefined();
      expect(apiCalls()).toHaveLength(3);
    })
  );
});
