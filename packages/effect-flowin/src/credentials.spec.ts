import type * as HttpClientRequest from 'effect/http/HttpClientRequest';

import { ResponseValidation } from '@distilled.cloud/core';
import { vi, expect, layer } from '@effect/vitest';
import * as Arr from 'effect/Array';
import * as ConfigProvider from 'effect/ConfigProvider';
import * as DateTime from 'effect/DateTime';
import * as Effect from 'effect/Effect';
import * as HttpClient from 'effect/http/HttpClient';
import * as HttpClientResponse from 'effect/http/HttpClientResponse';
import * as UrlParams from 'effect/http/UrlParams';
import * as Layer from 'effect/Layer';
import * as Redacted from 'effect/Redacted';
import * as Schema from 'effect/Schema';
import * as TestClock from 'effect/testing/TestClock';

import * as Flowin from './index.ts';

interface Recorded {
  readonly url: string;
  readonly method: string;
  readonly headers: HttpClientRequest.HttpClientRequest['headers'];
  readonly query: string;
  readonly body: string | undefined;
  readonly bodyContentType: string | undefined;
}

interface Reply {
  readonly status: number;
  readonly body?: string | Uint8Array;
  readonly contentType?: string;
}

type Handler = (request: Recorded) => Reply;

const apiBaseUrl = 'https://flowin.test/einvoicing';

// The one JSON encoder the fixtures use; `Schema` writes the text the scripted client sends, and fixtures are built before the runtime starts.
// oxlint-disable-next-line effecttsgo/schema-sync -- the scripted handlers and module fixtures are synchronous by contract
const encodeUnknownJson = Schema.encodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

const tokenReply: Reply = { status: 200, contentType: 'application/json', body: encodeUnknownJson({ access_token: 'token-1', expires_in: 3600 }) };

/**
 * @description Requests recorded by the scripted `HttpClient`, cleared before each test.
 */
let calls: Array<Recorded> = [];

/**
 * @description Reply the scripted `HttpClient` returns for the request being executed.
 */
const respond = vi.fn<Handler>(() => ({ status: 500 }));

const decodeJson = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));

const supplierList = { meta: { paging: { number: 0, size: 20, total: 0 } }, data: [] };

const TestHttp = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request: HttpClientRequest.HttpClientRequest) =>
    Effect.sync(() => {
      const body = request.body as { readonly contentType?: string; readonly text?: string };
      const recorded: Recorded = {
        body: body.text,
        bodyContentType: body.contentType,
        headers: request.headers,
        method: request.method,
        query: UrlParams.toString(request.urlParams),
        url: request.url,
      };
      calls.push(recorded);

      const reply = respond(recorded);
      const init: ResponseInit =
        reply.contentType !== undefined && reply.contentType !== ''
          ? { headers: { 'content-type': reply.contentType }, status: reply.status }
          : { status: reply.status };
      return HttpClientResponse.fromWeb(
        request,
        reply.body === undefined
          ? new Response(undefined, init)
          : new Response(reply.body instanceof Uint8Array ? Buffer.from(reply.body) : reply.body, init)
      );
    })
  )
);

/**
 * @description The scripted client served as Flowin's own {@link Flowin.FlowinHttpClient}. The production `credentials` layer is skipped because it
 * owns a mutual-TLS client; `makeClientCredentials` is the same token cache over the scripted transport.
 */
const TestFlowinClient = Layer.effect(Flowin.FlowinHttpClient, HttpClient.HttpClient).pipe(Layer.provide(TestHttp));

const TestCredentials = Layer.effect(
  Flowin.Credentials,
  Flowin.makeClientCredentials({ apiBaseUrl, clientId: 'client', clientSecret: Redacted.make('secret') })
).pipe(Layer.provide(TestFlowinClient));

/**
 * @description The Flowin credentials (a cached OAuth2 token) and the scripted clients every generated operation requires.
 */
const TestFlowin = Layer.mergeAll(TestHttp, TestFlowinClient, TestCredentials);

layer(TestFlowin, { buildPerTest: true })('flowin client', it => {
  it.beforeEach(() => {
    calls = [];
    vi.resetAllMocks();
  });

  it.effect('mints the client-credentials token once and sends it as a bearer token', () =>
    Effect.gen(function* () {
      respond.mockImplementation(request =>
        request.url === `${apiBaseUrl}/oauth2/token`
          ? tokenReply
          : { status: 200, contentType: 'application/vnd.api+json', body: encodeUnknownJson(supplierList) }
      );

      const now = DateTime.makeUnsafe({ year: 2024, month: 1, day: 1, hour: 0, minute: 0, second: 0, millisecond: 0 }).pipe(DateTime.toEpochMillis);
      vi.setSystemTime(now);
      yield* TestClock.setTime(now);
      const result = yield* Flowin.listSuppliers({}).pipe(Effect.flatMap(() => Flowin.listSuppliers({})));

      expect(result).toEqual(supplierList);
      expect(Arr.filter(calls, call => call.url === `${apiBaseUrl}/oauth2/token`)).toHaveLength(1);
      expect(calls[0]?.body).toBe('grant_type=client_credentials');
      expect(calls[0]?.headers['authorization']).toBe(`Basic ${btoa('client:secret')}`);
      const apiCalls = Arr.filter(calls, call => !(call.url === `${apiBaseUrl}/oauth2/token`));
      expect(Arr.map(apiCalls, call => call.headers['authorization'])).toEqual(['Bearer token-1', 'Bearer token-1']);
    })
  );

  it.effect('sends through the Flowin client, never an ambient HttpClient', () => {
    respond.mockImplementation(request =>
      request.url === `${apiBaseUrl}/oauth2/token`
        ? tokenReply
        : { status: 200, contentType: 'application/vnd.api+json', body: encodeUnknownJson(supplierList) }
    );

    const AmbientHttp = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make(() => Effect.die(new Error('the ambient HttpClient was used')))
    );

    return Effect.gen(function* () {
      const result = yield* Flowin.listSuppliers({}).pipe(Effect.provide([AmbientHttp, TestFlowinClient, TestCredentials]));

      expect(result).toEqual(supplierList);
    });
  });

  it.effect('sends JSON:API bodies with the JSON:API media type', () =>
    Effect.gen(function* () {
      respond.mockImplementation(request =>
        request.url === `${apiBaseUrl}/oauth2/token`
          ? tokenReply
          : { status: 200, contentType: 'application/vnd.api+json', body: encodeUnknownJson({ data: {} }) }
      );

      const body = { data: { type: 'peppolCustomerSearch' as const, attributes: { customerReference: '0208:0123456789' } } };
      const result = yield* Flowin.createPeppolCustomerSearch({ data: body.data });

      expect(result).toMatchObject({ data: {} });
      expect(calls[1]?.headers['content-type']).toBe('application/vnd.api+json');
      expect(yield* decodeJson(calls[1]?.body ?? '')).toEqual(body);
    })
  );

  it.effect('sends an XML document verbatim under its own media type', () =>
    Effect.gen(function* () {
      respond.mockImplementation(request =>
        request.url === `${apiBaseUrl}/oauth2/token`
          ? tokenReply
          : { status: 202, contentType: 'application/vnd.api+json', body: encodeUnknownJson({ data: {} }) }
      );

      const result = yield* Flowin.createPeppolOutboundInvoice({ supplierId: 'supplier-1', body: '<Invoice/>' });

      expect(result).toBeDefined();
      expect(calls[1]?.body).toBe('<Invoice/>');
      expect(calls[1]?.bodyContentType).toBe('application/xml');
      expect(calls[1]?.url).toBe('https://flowin.test/einvoicing/peppol/suppliers/supplier-1/invoices');
    })
  );

  it.effect('downloads a document byte-identical, including bytes that are not valid UTF-8', () =>
    Effect.gen(function* () {
      // `%PDF-1.7\n` plus bytes a UTF-8 text read would mangle or replace.
      const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0xff, 0xfe, 0x00, 0x80, 0x61]);
      respond.mockImplementation(request =>
        request.url === `${apiBaseUrl}/oauth2/token` ? tokenReply : { status: 200, contentType: 'application/pdf', body: pdfBytes }
      );

      const result = yield* Flowin.downloadPeppolInboundDocument({ documentId: 'document-1', format: 'factur-x' });

      expect(result.contentType).toBe('application/pdf');
      expect(result.bytes).toEqual(pdfBytes);
      const download = calls[1];
      expect(download?.url).toBe('https://flowin.test/einvoicing/peppol/inbound-documents/document-1?format=factur-x');
      expect(download?.headers['accept']).not.toBe('application/vnd.api+json');
    })
  );

  it.effect('downloads an XML document byte-identical under its own media type', () =>
    Effect.gen(function* () {
      const xmlBytes = new Uint8Array([...new TextEncoder().encode('<Invoice><Note>'), 0xff, 0xfe, ...new TextEncoder().encode('</Note></Invoice>')]);
      respond.mockImplementation(request =>
        request.url === `${apiBaseUrl}/oauth2/token` ? tokenReply : { status: 200, contentType: 'application/xml', body: xmlBytes }
      );

      const result = yield* Flowin.downloadPeppolInboundDocument({ documentId: 'document-1' });

      expect(result.contentType).toBe('application/xml');
      expect(result.bytes).toEqual(xmlBytes);
    })
  );

  it.effect('returns the typed JSON:API metadata when the document is fetched as metadata', () =>
    Effect.gen(function* () {
      const metadata = {
        data: {
          id: '94884e80-cc4a-4583-bd4a-288095c7876f',
          type: 'peppolInboundDocument',
          attributes: {
            createdAt: '2020-07-31T00:00:00Z',
            transmissionId: 'faa1edcd-de0c-4df9-987d-ea4d264375de',
            issuerReference: '0208:0123456789',
            issuerName: 'Example Issuer',
            documentNumber: 'INV-2020-001',
            format: 'bis-billing',
            technicalStatus: 'accepted',
            representations: [{ format: 'bis-billing', contentType: 'application/xml' }],
          },
          relationships: {
            supplier: { data: { id: '230b1601-f779-4b77-9b94-8e20eaa75e12', type: 'supplier' } },
            businessDocumentStatus: { data: { id: '34999c03-a497-4102-bf6b-f993bc490573', type: 'peppolInboundDocumentBusinessStatus' } },
          },
        },
      };
      respond.mockImplementation(request =>
        request.url === `${apiBaseUrl}/oauth2/token`
          ? tokenReply
          : { status: 200, contentType: 'application/vnd.api+json', body: encodeUnknownJson(metadata) }
      );

      const result = yield* Flowin.getPeppolInboundDocument({ documentId: '94884e80-cc4a-4583-bd4a-288095c7876f' });

      expect(result).toEqual(metadata);
      expect(result.data.relationships.businessDocumentStatus).toEqual({
        data: { id: '34999c03-a497-4102-bf6b-f993bc490573', type: 'peppolInboundDocumentBusinessStatus' },
      });
      expect(result.data.attributes.representations).toEqual([{ format: 'bis-billing', contentType: 'application/xml' }]);
      expect(calls[1]?.headers['accept']).toBe('application/vnd.api+json');
      expect(calls[1]?.url).not.toContain('format=');
    })
  );

  it.effect('requires the client certificate from the environment', () =>
    Effect.gen(function* () {
      const error = yield* Layer.build(Flowin.CredentialsFromEnv).pipe(
        Effect.provide(
          Layer.succeed(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord({ FLOWIN_CLIENT_ID: 'client', FLOWIN_CLIENT_SECRET: 'secret' }))
        ),
        Effect.scoped,
        Effect.flip
      );

      expect(error).toMatchObject({ _tag: 'ConfigError', message: expect.stringContaining('FLOWIN_CERT') });
    })
  );

  it.effect('rejects a response outside the spec paging bounds under strict validation', () =>
    Effect.gen(function* () {
      respond.mockImplementation(request =>
        request.url === `${apiBaseUrl}/oauth2/token`
          ? tokenReply
          : {
              status: 200,
              contentType: 'application/vnd.api+json',
              body: encodeUnknownJson({ meta: { paging: { number: 0, size: 2001, total: 0 } }, data: [] }),
            }
      );

      const error = yield* Effect.flip(Flowin.listSuppliers({}).pipe(Effect.provide(ResponseValidation.strict)));

      expect(error).toBeInstanceOf(Flowin.FlowinParseError);
      expect(error).toMatchObject({ cause: expect.objectContaining({ expected: 'size' }) });
    })
  );

  it.effect('turns a documented error response into its typed error', () =>
    Effect.gen(function* () {
      respond.mockImplementation(request =>
        request.url === `${apiBaseUrl}/oauth2/token`
          ? tokenReply
          : {
              status: 404,
              contentType: 'application/vnd.api+json',
              body: encodeUnknownJson({ errors: [{ code: 'not_found', detail: 'No supplier with that id' }] }),
            }
      );

      const error = yield* Effect.flip(Flowin.getPeppolInboundDocument({ documentId: 'document-1' }));

      expect(error).toBeInstanceOf(Flowin.NotFound);
      expect(error).toMatchObject({ _tag: 'NotFound', body: { errors: [{ code: 'not_found', detail: 'No supplier with that id' }] } });
    })
  );

  it.effect('fails with FlowinTokenRequestRejected when the token endpoint answers non-2xx', () =>
    Effect.gen(function* () {
      respond.mockImplementation(() => ({ status: 401, contentType: 'application/json', body: encodeUnknownJson({ error: 'invalid_client' }) }));

      const error = yield* Effect.flip(Flowin.listSuppliers({}));

      expect(error).toBeInstanceOf(Flowin.FlowinTokenRequestRejected);
      expect(error).toMatchObject({
        _tag: 'FlowinTokenRequestRejected',
        status: 401,
        body: encodeUnknownJson({ error: 'invalid_client' }),
        message: expect.stringContaining(encodeUnknownJson({ error: 'invalid_client' })),
      });
    })
  );

  it.effect('fails with FlowinTokenRequestServerError when the token endpoint answers 5xx', () =>
    Effect.gen(function* () {
      respond.mockImplementation(() => ({
        status: 503,
        contentType: 'application/json',
        body: encodeUnknownJson({ error: 'temporarily_unavailable' }),
      }));

      // Retry.none: a token 5xx is transient, so the default read policy would retry the mint
      // (with real backoff sleeps the test clock cannot advance past); this test pins the error.
      const error = yield* Effect.flip(Flowin.listSuppliers({}).pipe(Flowin.Retry.none));

      expect(error).toBeInstanceOf(Flowin.FlowinTokenRequestServerError);
      expect(error).toMatchObject({
        _tag: 'FlowinTokenRequestServerError',
        status: 503,
        body: encodeUnknownJson({ error: 'temporarily_unavailable' }),
        message: expect.stringContaining(encodeUnknownJson({ error: 'temporarily_unavailable' })),
      });
    })
  );

  it.effect('fails with FlowinTokenResponseUnreadable when the token body is not JSON', () =>
    Effect.gen(function* () {
      respond.mockImplementation(request =>
        request.url === `${apiBaseUrl}/oauth2/token`
          ? { status: 200, contentType: 'application/json', body: 'not json' }
          : { status: 200, contentType: 'application/vnd.api+json', body: encodeUnknownJson(supplierList) }
      );

      const error = yield* Effect.flip(Flowin.listSuppliers({}));

      expect(error).toBeInstanceOf(Flowin.FlowinTokenResponseUnreadable);
      expect(error).toMatchObject({ _tag: 'FlowinTokenResponseUnreadable', status: 200 });
    })
  );

  it.effect('fails with FlowinTokenResponseInvalid when the token body misses the access token', () =>
    Effect.gen(function* () {
      respond.mockImplementation(request =>
        request.url === `${apiBaseUrl}/oauth2/token`
          ? { status: 200, contentType: 'application/json', body: encodeUnknownJson({ expires_in: 3600 }) }
          : { status: 200, contentType: 'application/vnd.api+json', body: encodeUnknownJson(supplierList) }
      );

      const error = yield* Effect.flip(Flowin.listSuppliers({}));

      expect(error).toBeInstanceOf(Flowin.FlowinTokenResponseInvalid);
      expect(error).toMatchObject({ _tag: 'FlowinTokenResponseInvalid', status: 200 });
    })
  );
});
