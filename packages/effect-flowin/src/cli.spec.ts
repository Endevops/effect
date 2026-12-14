import type { HttpClientRequest } from 'effect/http';

import { NodeServices } from '@effect/platform-node';
import { expect, layer, vi } from '@effect/vitest';
import { Array as Arr, Effect, Layer, Option, Redacted, Schema, String as Str } from 'effect';
import * as Command from 'effect/cli/Command';
import { HttpClient, HttpClientResponse, UrlParams } from 'effect/http';

import { makeCli } from './cli.ts';
import * as Flowin from './index.ts';

interface Recorded {
  readonly url: string;
  readonly method: string;
  readonly query: string;
}

const apiBaseUrl = 'https://flowin.test/einvoicing';

// oxlint-disable-next-line effecttsgo/schema-sync -- the scripted handlers and module fixtures are synchronous by contract
const encodeUnknownJson = Schema.encodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

const tokenReply = { status: 200, contentType: 'application/json', body: encodeUnknownJson({ access_token: 'token-1', expires_in: 3600 }) };

/**
 * @description Requests recorded by the scripted `HttpClient`, cleared before each test.
 */
let calls: Array<Recorded> = [];

/**
 * @description Body (or raw text) the scripted client answers API calls with.
 */
let apiBody: unknown = { meta: { paging: { number: 0, size: 20, total: 0 } }, data: [] };
let apiRaw: string | undefined;
let apiStatus = 200;

const TestHttp = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request: HttpClientRequest.HttpClientRequest) =>
    Effect.sync(() => {
      calls.push({ method: request.method, query: UrlParams.toString(request.urlParams), url: request.url });
      const isToken = request.url === `${apiBaseUrl}/oauth2/token`;
      const body = isToken ? tokenReply.body : apiRaw !== undefined ? apiRaw : encodeUnknownJson(apiBody);
      const init: ResponseInit = isToken
        ? { headers: { 'content-type': tokenReply.contentType }, status: tokenReply.status }
        : apiRaw !== undefined
          ? { headers: { 'content-type': 'application/xml' }, status: apiStatus }
          : { headers: { 'content-type': 'application/vnd.api+json' }, status: apiStatus };
      return HttpClientResponse.fromWeb(request, new Response(body, init));
    })
  )
);

const TestFlowinClient = Layer.effect(Flowin.FlowinHttpClient, HttpClient.HttpClient).pipe(Layer.provide(TestHttp));

const TestCredentials = Layer.effect(
  Flowin.Credentials,
  Flowin.makeClientCredentials({ apiBaseUrl, clientId: 'client', clientSecret: Redacted.make('secret') })
).pipe(Layer.provide(TestFlowinClient));

const TestFlowin = Layer.mergeAll(TestHttp, TestFlowinClient, TestCredentials);

const pathOf = (url: string): string => Str.split('?')(url)[0];

const runCli = (args: ReadonlyArray<string>) =>
  Command.runWith(makeCli(TestFlowin), { version: '1.2.0' })(args).pipe(Effect.provide(NodeServices.layer));

const lastApiCall = (): Recorded => {
  const call = Option.getOrUndefined(Arr.last(Arr.filter(calls, entry => entry.url !== `${apiBaseUrl}/oauth2/token`)));
  expect(call).toBeDefined();
  return call!;
};

layer(TestFlowin, { buildPerTest: true })('flowin cli', it => {
  it.beforeEach(() => {
    calls = [];
    apiBody = { meta: { paging: { number: 0, size: 20, total: 0 } }, data: [] };
    apiRaw = undefined;
    apiStatus = 200;
    vi.resetAllMocks();
  });

  it.effect('shows help without credentials and makes no request', () =>
    Effect.gen(function* () {
      yield* Command.runWith(makeCli(), { version: '1.2.0' })(['--help']).pipe(Effect.provide(NodeServices.layer));
      expect(calls).toEqual([]);
    })
  );

  it.effect('suppliers list sends the onboarding, identification and paging filters', () =>
    Effect.gen(function* () {
      yield* runCli([
        'suppliers',
        'list',
        '--onboarding-status',
        'ONBOARDED',
        '--enterprise-identification',
        'BE0123456789',
        '--page-number',
        '2',
        '--page-size',
        '50',
      ]);
      const call = lastApiCall();
      expect(call.method).toBe('GET');
      expect(pathOf(call.url)).toBe(`${apiBaseUrl}/suppliers`);
      expect(decodeURIComponent(call.url)).toContain('onboardingStatus=ONBOARDED');
      expect(decodeURIComponent(call.url)).toContain('enterpriseIdentification=BE0123456789');
      expect(decodeURIComponent(call.url)).toContain('page[number]=2');
      expect(decodeURIComponent(call.url)).toContain('page[size]=50');
    })
  );

  it.effect('suppliers get and enrollment take the supplier id', () =>
    Effect.gen(function* () {
      apiBody = { data: {} };
      yield* runCli(['suppliers', 'get', 'supplier-1']);
      yield* runCli(['suppliers', 'enrollment', 'supplier-1']);
      const urls = Arr.map(
        Arr.filter(calls, call => call.url !== `${apiBaseUrl}/oauth2/token`),
        call => call.url
      );
      expect(urls).toEqual([`${apiBaseUrl}/suppliers/supplier-1`, `${apiBaseUrl}/suppliers/supplier-1/enrollment`]);
    })
  );

  it.effect('peppol registrations and outbound lookups take supplierId first', () =>
    Effect.gen(function* () {
      apiBody = { data: [] };
      yield* runCli(['peppol', 'registrations', 'list', 'supplier-1']);
      yield* runCli(['peppol', 'outbound-invoices', 'get', 'supplier-1', 'invoice-1']);
      yield* runCli(['peppol', 'outbound-credit-notes', 'get', 'supplier-1', 'credit-1']);
      const urls = Arr.map(
        Arr.filter(calls, call => call.url !== `${apiBaseUrl}/oauth2/token`),
        call => call.url
      );
      expect(urls).toEqual([
        `${apiBaseUrl}/peppol/suppliers/supplier-1/registrations`,
        `${apiBaseUrl}/peppol/suppliers/supplier-1/invoices/invoice-1`,
        `${apiBaseUrl}/peppol/suppliers/supplier-1/credit-notes/credit-1`,
      ]);
    })
  );

  it.effect('peppol outbound-documents list requires the status-change window', () =>
    Effect.gen(function* () {
      yield* runCli([
        'peppol',
        'outbound-documents',
        'list',
        '--from-status-changed',
        '2026-01-01T00:00:00+01:00',
        '--supplier-id',
        'supplier-1',
        '--page-size',
        '10',
      ]);
      const call = lastApiCall();
      expect(pathOf(call.url)).toBe(`${apiBaseUrl}/peppol/documents`);
      expect(decodeURIComponent(call.url)).toContain('fromStatusChanged=2026-01-01T00:00:00+01:00');
      expect(decodeURIComponent(call.url)).toContain('supplierId=supplier-1');
      expect(decodeURIComponent(call.url)).toContain('page[size]=10');
    })
  );

  it.effect('peppol inbound-documents list repeats technical-status and get sends format', () =>
    Effect.gen(function* () {
      yield* runCli([
        'peppol',
        'inbound-documents',
        'list',
        '--technical-status',
        'accepted',
        '--technical-status',
        'rejected',
        '--supplier-id',
        'supplier-1',
      ]);
      let call = lastApiCall();
      expect(pathOf(call.url)).toBe(`${apiBaseUrl}/peppol/inbound-documents`);
      expect(decodeURIComponent(call.url)).toContain('technicalStatus=accepted');
      expect(decodeURIComponent(call.url)).toContain('technicalStatus=rejected');

      apiRaw = '<Invoice/>';
      yield* runCli(['peppol', 'inbound-documents', 'get', 'document-1', '--format', 'si-ubl']);
      call = lastApiCall();
      expect(pathOf(call.url)).toBe(`${apiBaseUrl}/peppol/inbound-documents/document-1`);
      expect(decodeURIComponent(call.url)).toContain('format=si-ubl');
    })
  );

  it.effect('peppol inbound business-statuses take documentId first', () =>
    Effect.gen(function* () {
      apiBody = { data: [] };
      yield* runCli(['peppol', 'inbound-documents', 'business-statuses', 'list', 'document-1']);
      yield* runCli(['peppol', 'inbound-documents', 'business-statuses', 'get', 'document-1', 'status-1']);
      const urls = Arr.map(
        Arr.filter(calls, call => call.url !== `${apiBaseUrl}/oauth2/token`),
        call => call.url
      );
      expect(urls).toEqual([
        `${apiBaseUrl}/peppol/inbound-documents/document-1/business-statuses`,
        `${apiBaseUrl}/peppol/inbound-documents/document-1/business-statuses/status-1`,
      ]);
    })
  );

  it.effect('zoomit lookups and document list hit the zoomit paths', () =>
    Effect.gen(function* () {
      apiBody = { data: {} };
      yield* runCli(['zoomit', 'invoices', 'get', 'supplier-1', 'invoice-1']);
      yield* runCli(['zoomit', 'credit-notes', 'get', 'supplier-1', 'credit-1']);
      yield* runCli(['zoomit', 'documents', 'list', '--from-status-changed', '2026-01-01T00:00:00+01:00']);
      const urls = Arr.map(
        Arr.filter(calls, call => call.url !== `${apiBaseUrl}/oauth2/token`),
        call => pathOf(call.url)
      );
      expect(urls).toEqual([
        `${apiBaseUrl}/zoomit/suppliers/supplier-1/invoices/invoice-1`,
        `${apiBaseUrl}/zoomit/suppliers/supplier-1/credit-notes/credit-1`,
        `${apiBaseUrl}/zoomit/documents`,
      ]);
    })
  );

  it.effect('reporting lookups take supplierId then id', () =>
    Effect.gen(function* () {
      apiBody = { data: {} };
      yield* runCli(['reporting', 'b2b-transactions', 'get', 'supplier-1', 'tx-1']);
      yield* runCli(['reporting', 'b2c-transactions', 'get', 'supplier-1', 'tx-2']);
      yield* runCli(['reporting', 'b2b-payments', 'get', 'supplier-1', 'pay-1']);
      yield* runCli(['reporting', 'b2c-payments', 'get', 'supplier-1', 'pay-2']);
      const urls = Arr.map(
        Arr.filter(calls, call => call.url !== `${apiBaseUrl}/oauth2/token`),
        call => call.url
      );
      expect(urls).toEqual([
        `${apiBaseUrl}/reporting/suppliers/supplier-1/b2b-transactions/tx-1`,
        `${apiBaseUrl}/reporting/suppliers/supplier-1/b2c-transactions/tx-2`,
        `${apiBaseUrl}/reporting/suppliers/supplier-1/b2b-payments/pay-1`,
        `${apiBaseUrl}/reporting/suppliers/supplier-1/b2c-payments/pay-2`,
      ]);
    })
  );

  it.effect('a typed API error fails the command', () =>
    Effect.gen(function* () {
      apiStatus = 404;
      apiBody = { errors: [{ code: 'not_found', detail: 'No supplier with that id' }] };
      const error = yield* Effect.flip(runCli(['suppliers', 'get', 'supplier-1']));
      expect(error).toMatchObject({ _tag: 'NotFound' });
    })
  );
});
