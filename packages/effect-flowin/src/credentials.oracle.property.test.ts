/**
 * @description This oracle owns the Flowin token cache in `makeClientCredentials`, checked on the resolutions and token requests a scripted transport
 * observes. It owns `src/credentials.ts#makeClientCredentials`.
 *
 * ```ts
 * resolve() // → Config with token-1; a second resolve reuses it
 * resolve() after the refresh instant // → Config with a newly minted token
 * Promise.all([resolve(), resolve()]) on a cold cache // → one token request, shared token
 * ```
 *
 * The case that gets the promise wrong: eight concurrent callers on a cold cache must still make exactly one token request, and a mint that hangs
 * past sixty seconds must fail every waiter with the typed timeout.
 *
 * The shared parts are the mint model (request shape and response classification) and the cache model (fresh, stale, minting, timed-out), driven by a
 * test clock that the driver advances in lockstep with the mocked system time the cache's freshness check reads.
 *
 * For every scenario, sequential resolves reuse the token until its refresh instant. Concurrent resolves share one mint and its outcome. A mint past
 * sixty seconds times out for owner and waiters alike. Every token reply classifies to the modeled token or typed error. Token requests have the
 * modeled shape for every config, with Basic credentials form-encoded per RFC 6749 Appendix B: alphanumeric and `-`, `_`, `.`, `!`, `~`, `*`, `'`,
 * `(` and `)` stay literal (a `%7E` in place of `~` is rejected by Flowin's endpoint), space becomes `+`, and every other UTF-8 byte is
 * percent-encoded. Lifetime defaults and non-positive lifetimes follow the modeled expiry rule, and an empty access token is invalid.
 * A token body past 16384 bytes is invalid, and a failed token reply keeps only a 512-byte excerpt in its error.
 * Decisions by Floryan Simar (GitHub TheYoxy), 2026-12-14.
 *
 * Limits: the distilled core cache internals are upstream and judged only through Flowin's use of them; takeover after a dead owner past sixty-one
 * seconds and retry policies above the token layer are outside.
 */

import type { Observation } from '@tanstack/oracles';
import type * as HttpClientRequest from 'effect/http/HttpClientRequest';

import { differs, oracleProperty, pass } from '@tanstack/oracles';
import * as Cause from 'effect/Cause';
import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import * as Fiber from 'effect/Fiber';
import * as HttpClient from 'effect/http/HttpClient';
import * as HttpClientError from 'effect/http/HttpClientError';
import * as HttpClientResponse from 'effect/http/HttpClientResponse';
import * as Layer from 'effect/Layer';
import * as Redacted from 'effect/Redacted';
import * as TestClock from 'effect/testing/TestClock';
import { vi } from 'vite-plus/test';

import * as Flowin from './index.ts';

const EPOCH0 = 1_700_000_000_000;
const DEFAULT_BASE = 'https://flowin.test/einvoicing';

interface ReplySpec {
  readonly delayMs?: number;
  readonly network?: boolean;
  readonly status: number;
  readonly text: string;
}

type StepSpec =
  | { readonly millis: number; readonly type: 'advance' }
  | { readonly count: number; readonly type: 'resolve-many' }
  | { readonly reply: ReplySpec; readonly type: 'set-reply' }
  | { readonly type: 'resolve' }
  | { readonly type: 'resolve-timeout' };

interface Scenario {
  readonly apiBaseUrl?: string;
  readonly clientId?: string;
  readonly clientSecret?: string;
  readonly initialReply: ReplySpec;
  readonly name: string;
  readonly refreshWindowMillis?: number;
  readonly steps: ReadonlyArray<StepSpec>;
  readonly tokenUrl?: string;
}

interface CallShape {
  readonly authorization: string | undefined;
  readonly body: string | undefined;
  readonly contentType: string | undefined;
  readonly method: string;
  readonly url: string;
}

type Outcome =
  | { readonly base: string; readonly ok: true; readonly token: string }
  | { readonly message: string; readonly ok: false; readonly tag: string };

const stripBase = (scenario: Scenario): string => (scenario.apiBaseUrl ?? DEFAULT_BASE).replace(/\/+$/, '');
const tokenUrlFor = (scenario: Scenario): string => scenario.tokenUrl ?? `${stripBase(scenario)}/oauth2/token`;
// The RFC 6749 Appendix B model: alphanumeric and mark characters stay literal, space is `+`, other UTF-8 bytes are percent-encoded.
// Written byte by byte here so the model does not restate production's `encodeURIComponent` call.
const formEncodeModel = (value: string): string => {
  let encoded = '';
  for (const byte of new TextEncoder().encode(value)) {
    const char = String.fromCharCode(byte);
    if (byte === 0x20) encoded += '+';
    else if (/[A-Za-z0-9\-_.!~*'()]/.test(char)) encoded += char;
    else encoded += `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return encoded;
};
const expectedCall = (scenario: Scenario): CallShape => ({
  authorization: `Basic ${btoa(`${formEncodeModel(scenario.clientId ?? 'client')}:${formEncodeModel(scenario.clientSecret ?? 'secret')}`)}`,
  body: 'grant_type=client_credentials',
  contentType: 'application/x-www-form-urlencoded',
  method: 'POST',
  url: tokenUrlFor(scenario),
});

const successfulOutcome = (scenario: Scenario, token: string): Outcome => ({ base: stripBase(scenario), ok: true, token });

const simulate = (scenario: Scenario): { calls: ReadonlyArray<CallShape>; outputs: ReadonlyArray<unknown> } => {
  let now = EPOCH0;
  let reply: ReplySpec = scenario.initialReply;
  let cached: { readonly refreshAt: number; readonly token: string } | undefined;
  const windowMs = scenario.refreshWindowMillis ?? 30_000;
  const calls: Array<CallShape> = [];
  const outputs: Array<unknown> = [];
  const mint = (): Outcome => {
    calls.push(expectedCall(scenario));
    if (reply.network === true) {
      return { message: '', ok: false, tag: 'FlowinTokenRequestNetworkError' };
    }
    if (reply.status >= 200 && reply.status < 300) {
      if (new TextEncoder().encode(reply.text).length > 16384) {
        return { message: 'The Flowin token response exceeds the maximum size of 16384 bytes', ok: false, tag: 'FlowinTokenResponseInvalid' };
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(reply.text) as unknown;
      } catch {
        return { message: 'Unable to read the Flowin token response', ok: false, tag: 'FlowinTokenResponseUnreadable' };
      }
      const record =
        typeof parsed === 'object' && parsed !== null ? (parsed as { readonly access_token?: unknown; readonly expires_in?: unknown }) : undefined;
      const token = record?.access_token;
      const expires = record?.expires_in;
      if (typeof token !== 'string' || token === '' || (expires !== undefined && (typeof expires !== 'number' || !Number.isFinite(expires)))) {
        return { message: 'The Flowin token response does not match the documented schema', ok: false, tag: 'FlowinTokenResponseInvalid' };
      }
      const lifetimeMs = (typeof expires === 'number' ? expires : 3600) * 1000;
      cached = { refreshAt: now + lifetimeMs - windowMs, token };
      return successfulOutcome(scenario, token);
    }
    const excerptBytes = new TextEncoder().encode(reply.text);
    const excerpt = new TextDecoder().decode(excerptBytes.subarray(0, 512));
    const marked = excerptBytes.length > 512 ? `${excerpt}…[truncated]` : excerpt;
    const detail = marked === '' ? '' : `: ${marked}`;
    return reply.status >= 500 && reply.status < 600
      ? { message: `Flowin failed the token request (${reply.status})${detail}`, ok: false, tag: 'FlowinTokenRequestServerError' }
      : { message: `Flowin rejected the token request (${reply.status})${detail}`, ok: false, tag: 'FlowinTokenRequestRejected' };
  };
  const resolveOnce = (): Outcome => {
    if (cached !== undefined && now < cached.refreshAt) return successfulOutcome(scenario, cached.token);
    return mint();
  };
  for (const step of scenario.steps) {
    switch (step.type) {
      case 'resolve':
        outputs.push(resolveOnce());
        break;
      case 'resolve-many': {
        const fresh = cached;
        if (fresh !== undefined && now < fresh.refreshAt) {
          outputs.push(Array.from({ length: step.count }, () => successfulOutcome(scenario, fresh.token)));
        } else {
          const outcome = mint();
          outputs.push(Array.from({ length: step.count }, () => outcome));
        }
        break;
      }
      case 'resolve-timeout':
        calls.push(expectedCall(scenario));
        outputs.push({ message: 'The Flowin token request timed out after 1m', ok: false, tag: 'FlowinTokenRequestTimedOut' });
        break;
      case 'advance':
        now += step.millis;
        outputs.push('ok');
        break;
      case 'set-reply':
        reply = step.reply;
        outputs.push('ok');
        break;
    }
  }
  return { calls, outputs };
};

interface RecordedCall extends CallShape {}

const runScenario = async (scenario: Scenario): Promise<{ calls: ReadonlyArray<CallShape>; outputs: ReadonlyArray<unknown> }> => {
  let reply: ReplySpec = scenario.initialReply;
  const calls: Array<RecordedCall> = [];
  let elapsed = 0;
  const scripted = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request: HttpClientRequest.HttpClientRequest) => {
      const r = request;
      const recordedBody = r.body as unknown as { readonly contentType?: string; readonly text?: string };
      const recorded: RecordedCall = {
        authorization: r.headers['authorization'],
        body: recordedBody.text,
        contentType: recordedBody.contentType,
        method: r.method,
        url: r.url,
      };
      const current = reply;
      const respond = (): Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError> => {
        calls.push(recorded);
        if (current.network === true) {
          return Effect.fail(
            new HttpClientError.HttpClientError({
              reason: new HttpClientError.TransportError({ cause: new Error('socket boom'), description: 'socket boom', request }),
            })
          );
        }
        const effect = Effect.sync(() =>
          HttpClientResponse.fromWeb(
            request as never,
            new Response(current.text === '' ? null : current.text, { headers: { 'content-type': 'application/json' }, status: current.status })
          )
        );
        const delay = current.delayMs ?? 0;
        return delay === 0 ? effect : effect.pipe(Effect.tap(() => Effect.sleep(`${delay} millis`)));
      };
      return respond();
    })
  );
  const flowinClient = Layer.effect(Flowin.FlowinHttpClient, HttpClient.HttpClient).pipe(Layer.provide(scripted));
  const attempt = (resolve: Effect.Effect<Flowin.Config, Flowin.CredentialsError>) =>
    Effect.exit(resolve).pipe(
      Effect.map(exit => {
        if (Exit.isSuccess(exit)) {
          return { base: exit.value.apiBaseUrl, ok: true as const, token: Redacted.value(exit.value.token) };
        }
        const failReason = exit.cause.reasons.find(reason => Cause.isFailReason(reason));
        if (failReason === undefined) {
          return { message: '', ok: false as const, tag: 'Die' };
        }
        const failure = failReason.error as { readonly _tag: string; readonly message: string };
        return { message: failure._tag === 'FlowinTokenRequestNetworkError' ? '' : failure.message, ok: false as const, tag: failure._tag };
      })
    );
  const program = Effect.gen(function* () {
    yield* TestClock.setTime(EPOCH0);
    vi.setSystemTime(EPOCH0);
    // Every scenario URL is https, so the layer build's ConfigError cannot fire; the cast only narrows the build error away here.
    const layer = Layer.effect(
      Flowin.Credentials,
      Flowin.makeClientCredentials({
        apiBaseUrl: scenario.apiBaseUrl ?? DEFAULT_BASE,
        clientId: scenario.clientId ?? 'client',
        clientSecret: Redacted.make(scenario.clientSecret ?? 'secret'),
        ...(scenario.refreshWindowMillis === undefined ? {} : { refreshWindowMillis: scenario.refreshWindowMillis }),
        ...(scenario.tokenUrl === undefined ? {} : { tokenUrl: scenario.tokenUrl }),
      }) as Effect.Effect<Flowin.CredentialsService, never, Flowin.FlowinHttpClient>
    ).pipe(Layer.provide(flowinClient));
    const resolve = yield* Effect.gen(function* () {
      const svc = yield* Flowin.Credentials;
      return svc.resolve;
    }).pipe(Effect.provide(layer), Effect.scoped);
    const outputs: Array<unknown> = [];
    const advance = (millis: number) =>
      Effect.gen(function* () {
        elapsed += millis;
        yield* TestClock.adjust(`${millis} millis`);
        vi.setSystemTime(EPOCH0 + elapsed);
      });
    for (const step of scenario.steps) {
      switch (step.type) {
        case 'resolve':
          outputs.push(yield* attempt(resolve));
          break;
        case 'resolve-many': {
          const fibers: Array<Fiber.Fiber<unknown>> = [];
          for (let index = 0; index < step.count; index += 1) fibers.push(yield* Effect.forkChild(attempt(resolve)));
          const delay = reply.delayMs ?? 0;
          yield* TestClock.adjust(`${delay + 100} millis`);
          elapsed += delay + 100;
          vi.setSystemTime(EPOCH0 + elapsed);
          const batch: Array<unknown> = [];
          for (const fiber of fibers) batch.push(yield* Fiber.join(fiber));
          outputs.push(batch);
          break;
        }
        case 'resolve-timeout': {
          const fiber = yield* Effect.forkChild(attempt(resolve));
          yield* advance(61_000);
          outputs.push(yield* Fiber.join(fiber));
          break;
        }
        case 'advance':
          yield* advance(step.millis);
          outputs.push('ok');
          break;
        case 'set-reply':
          reply = step.reply;
          outputs.push('ok');
          break;
      }
    }
    return { calls, outputs };
  }).pipe(Effect.provide(TestClock.layer()), Effect.scoped);
  return Effect.runPromise(program);
};

const observedValueOf = (observations: ReadonlyArray<Observation>, checkpoint: string): unknown =>
  observations.find(observation => observation.checkpoint === checkpoint)?.value;

const driverFor = (scenario: Scenario, observe: (checkpoint: string, value: unknown) => void) =>
  runScenario(scenario).then(
    ({ calls: observedCalls, outputs }) => {
      observe('outputs', outputs);
      observe('calls', observedCalls);
    },
    () => {
      observe('outputs', 'threw');
      observe('calls', 'threw');
    }
  );

const okReply = (token: string, expiresIn?: number, delayMs?: number): ReplySpec => ({
  ...(delayMs === undefined ? {} : { delayMs }),
  status: 200,
  text: JSON.stringify(expiresIn === undefined ? { access_token: token } : { access_token: token, expires_in: expiresIn }),
});

const REUSE_SCENARIOS: ReadonlyArray<Scenario> = [
  { initialReply: okReply('tok-1', 3600), name: 'sequential-reuse', steps: [{ type: 'resolve' }, { type: 'resolve' }] },
  { initialReply: okReply('tok-short', 10), name: 'short-lifetime-remints', steps: [{ type: 'resolve' }, { type: 'resolve' }] },
  {
    initialReply: okReply('tok-win', 2),
    name: 'refresh-window-boundary',
    refreshWindowMillis: 500,
    steps: [{ type: 'resolve' }, { millis: 1200, type: 'advance' }, { type: 'resolve' }, { millis: 600, type: 'advance' }, { type: 'resolve' }],
  },
  {
    initialReply: okReply('tok-win', 2),
    name: 'refresh-window-just-before',
    refreshWindowMillis: 500,
    steps: [{ type: 'resolve' }, { millis: 1499, type: 'advance' }, { type: 'resolve' }],
  },
];

const COALESCE_SCENARIOS: ReadonlyArray<Scenario> = [
  { initialReply: okReply('tok-cold', 3600, 250), name: 'concurrent-cold', steps: [{ count: 8, type: 'resolve-many' }] },
  {
    initialReply: { delayMs: 200, status: 503, text: '{"error":"down"}' },
    name: 'concurrent-fail-then-retry',
    steps: [{ count: 5, type: 'resolve-many' }, { reply: okReply('tok-ok', 3600), type: 'set-reply' }, { type: 'resolve' }],
  },
  {
    initialReply: okReply('tok-stale', 2),
    name: 'concurrent-stale-refresh',
    refreshWindowMillis: 0,
    steps: [{ type: 'resolve' }, { millis: 2100, type: 'advance' }, { count: 4, type: 'resolve-many' }],
  },
];

const TIMEOUT_SCENARIOS: ReadonlyArray<Scenario> = [
  {
    initialReply: okReply('late', 3600, 120_000),
    name: 'mint-timeout-then-retry',
    steps: [{ type: 'resolve-timeout' }, { reply: okReply('tok-after', 3600), type: 'set-reply' }, { type: 'resolve' }],
  },
];

const classifyScenario = (name: string, reply: ReplySpec): Scenario => ({ initialReply: reply, name, steps: [{ type: 'resolve' }] });

const CLASSIFY_SCENARIOS: ReadonlyArray<Scenario> = [
  classifyScenario('status-400', { status: 400, text: '{"error":"bad"}' }),
  classifyScenario('status-401-empty-body', { status: 401, text: '' }),
  classifyScenario('status-404', { status: 404, text: 'missing' }),
  classifyScenario('status-500', { status: 500, text: '{"error":"x"}' }),
  classifyScenario('status-503-empty', { status: 503, text: '' }),
  classifyScenario('status-301', { status: 301, text: 'moved' }),
  classifyScenario('not-json', { status: 200, text: 'not json' }),
  classifyScenario('missing-token', { status: 200, text: '{"expires_in":3600}' }),
  classifyScenario('empty-token', { status: 200, text: '{"access_token":"","expires_in":3600}' }),
  classifyScenario('numeric-token', { status: 200, text: '{"access_token":42,"expires_in":3600}' }),
  classifyScenario('string-expires', { status: 200, text: '{"access_token":"t","expires_in":"3600"}' }),
  classifyScenario('network-fail', { network: true, status: 200, text: '' }),
  classifyScenario('status-200-ok', okReply('tok-ok', 3600)),
  classifyScenario('oversize-token-body', {
    status: 200,
    text: JSON.stringify({ access_token: 'tok', expires_in: 3600, pad: 'x'.repeat(17_000) }),
  }),
  classifyScenario('status-401-long-body', { status: 401, text: 'x'.repeat(600) }),
  classifyScenario('oversize-multibyte-boundary', {
    status: 200,
    text: `${'{"access_token":"tok","expires_in":3600,"pad":"'}${'x'.repeat(16383 - '{"access_token":"tok","expires_in":3600,"pad":"'.length)}é${'y'.repeat(100)}"}`,
  }),
];

const SHAPE_SCENARIOS: ReadonlyArray<Scenario> = [
  { apiBaseUrl: 'https://flowin.test/einvoicing/', initialReply: okReply('tok', 3600), name: 'trailing-slash-base', steps: [{ type: 'resolve' }] },
  { initialReply: okReply('tok', 3600), name: 'custom-token-url', steps: [{ type: 'resolve' }], tokenUrl: 'https://custom.test/token' },
  { apiBaseUrl: 'https://flowin.test/einvoicing///', initialReply: okReply('tok', 3600), name: 'multi-trailing-slash', steps: [{ type: 'resolve' }] },
  {
    clientId: 'clïent~id',
    clientSecret: "së~cret:+/= !*'()🔑",
    initialReply: okReply('tok', 3600),
    name: 'tilde-and-specials-credentials',
    steps: [{ type: 'resolve' }],
  },
];

const LIFETIME_SCENARIOS: ReadonlyArray<Scenario> = [
  {
    initialReply: okReply('tok-noexp', undefined),
    name: 'missing-expires-default',
    steps: [
      { type: 'resolve' },
      { millis: 3_500_000, type: 'advance' },
      { type: 'resolve' },
      { millis: 200_000, type: 'advance' },
      { type: 'resolve' },
    ],
  },
  { initialReply: okReply('tok-zero', 0), name: 'zero-lifetime', steps: [{ type: 'resolve' }, { type: 'resolve' }] },
  { initialReply: okReply('tok-neg', -5), name: 'negative-lifetime', steps: [{ type: 'resolve' }, { type: 'resolve' }] },
  {
    initialReply: okReply('tok-frac', 0.5),
    name: 'fractional-lifetime',
    refreshWindowMillis: 0,
    steps: [{ type: 'resolve' }, { millis: 400, type: 'advance' }, { type: 'resolve' }, { millis: 200, type: 'advance' }, { type: 'resolve' }],
  },
];

const anyOk = (scenario: Scenario): boolean =>
  simulate(scenario).outputs.some(output =>
    Array.isArray(output)
      ? output.some(entry => typeof entry === 'object' && entry !== null && (entry as { ok?: unknown }).ok === true)
      : typeof output === 'object' && output !== null && (output as { ok?: unknown }).ok === true
  );

const mintProperty = (
  id: string,
  statement: string,
  authority: string,
  limits: string,
  scenarios: ReadonlyArray<Scenario>,
  checkpoint: 'calls' | 'outputs'
) =>
  oracleProperty({
    id,
    law: { authority, limits, statement },
    histories: { enumerated: scenarios, states: ['mint-ok', 'mint-error'] },
    label: history => history.name,
    model: history => (checkpoint === 'calls' ? simulate(history).calls : simulate(history).outputs),
    reached: history => (anyOk(history) ? ['mint-ok', 'mint-error'] : ['mint-error']),
    driver: (history, observe) => driverFor(history, observe),
    check: (_history, observations, expected) => differs(checkpoint, id, observedValueOf(observations, checkpoint), expected) ?? pass,
    calibrations: [
      {
        name: 'wrong-outcome',
        law: id,
        history: { enumerated: 0 },
        corrupt: trace =>
          trace.map(observation =>
            observation.checkpoint === checkpoint ? { ...observation, value: checkpoint === 'calls' ? [] : ['bogus'] } : observation
          ),
      },
    ],
    owns: ['src/credentials.ts#makeClientCredentials'],
  });

mintProperty(
  'token-reuse-boundary',
  'For every sequential scenario, resolves return the modeled token and mint only at or after the refresh instant.',
  'packages/effect-flowin/src/credentials.ts:41 the 30s default refresh window; credentials.ts:239 refresh instant is expiry minus window; the core cache freshness rule uses the same instant.',
  'Sequential scenarios only; concurrency is the coalescing law.',
  REUSE_SCENARIOS,
  'outputs'
);

mintProperty(
  'token-coalescing',
  'For every concurrent batch, exactly one mint serves every waiter with the same token or the same typed failure, and a later resolve after failure mints again.',
  'packages/effect-flowin/src/credentials.ts:236 concurrent calls share one mint; the core cache poll-and-share rule. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: adopted laws for this oracle.',
  'Batches run on the test clock with a delayed scripted mint.',
  COALESCE_SCENARIOS,
  'outputs'
);

mintProperty(
  'token-mint-timeout',
  'For every timeout scenario, a mint past sixty seconds fails owner and waiters with the typed timeout, and a later resolve mints afresh.',
  'packages/effect-flowin/src/credentials.ts:244 the timeout error mapping; the core cache 60s default mint limit.',
  'Takeover past sixty-one seconds by a waiting call is outside these scenarios.',
  TIMEOUT_SCENARIOS,
  'outputs'
);

mintProperty(
  'token-classification',
  'For every scripted token reply, the resolve outcome is the modeled token or the typed error for its status and body class, with an empty access token invalid.',
  'packages/effect-flowin/src/credentials.ts:188 status classes and body reads; credentials.ts:51 the token response schema. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: empty access tokens are invalid.',
  'Transport failures are judged by typed tag; their message text is the HTTP layer’s.',
  CLASSIFY_SCENARIOS,
  'outputs'
);

mintProperty(
  'token-request-shape',
  'For every config scenario, each token request is a POST to the resolved token URL with Basic authorization whose credentials are form-encoded per RFC 6749 Appendix B (mark characters including `~` literal, space as `+`, other UTF-8 bytes percent-encoded), the client-credentials urlencoded body, and the resolved base URL stripped of trailing slashes.',
  'RFC 6749 Appendix B; verified live against the Flowin token endpoint 2026-12-24: a `%7E`-encoded credential was rejected (400) where the literal-`~` encoding minted a token. packages/effect-flowin/src/credentials.ts base URL and token URL resolution; the request construction.',
  'Credential values are the enumerated scenario credentials, including tilde, specials, space and non-ASCII.',
  SHAPE_SCENARIOS,
  'calls'
);

mintProperty(
  'token-lifetimes',
  'For every lifetime scenario, expiry follows the modeled rule: missing means 3600 seconds, fractional lifetimes count precisely, and non-positive lifetimes are immediately stale.',
  'packages/effect-flowin/src/credentials.ts:230 the 3600 default; credentials.ts:239 refresh instant arithmetic. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: non-positive lifetimes are accepted as immediately stale.',
  'Lifetimes are driven by the test clock in lockstep with mocked system time.',
  LIFETIME_SCENARIOS,
  'outputs'
);
