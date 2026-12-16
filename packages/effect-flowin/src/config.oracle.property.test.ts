/**
 * @description This oracle owns Flowin configuration resolution, checked on the resolved config and build errors a provided config environment
 * produces. It owns `resolveCredentialsConfig`, `credentialsWithOverrides`, and `CredentialsFromEnv` in `src/credentials.ts`.
 *
 * ```ts
 * resolveCredentialsConfig({ clientId: '' }) // → falls back to FLOWIN_CLIENT_ID
 * resolveCredentialsConfig({}) with no env // → ConfigError: both required
 * ```
 *
 * The case that gets the promise wrong: an empty-string override silently wins over a working environment value, including for the base URL.
 *
 * The shared part is the merge model: an override wins when present and non-empty, the environment value counts only when present and non-empty, and
 * the base URL then falls back to its default. Decisions by Floryan Simar (GitHub TheYoxy), 2026-12-14: empty overrides fall back like empty env
 * values. Whitespace-only values count as empty everywhere.
 *
 * For every scenario, resolved fields follow the merge model. Resolution fails with the both-required message exactly when the merged id or secret is
 * absent. Certificate failures list exactly the missing labels in cert, key, CA order. Optional fields are present exactly when a value survives
 * merging. Endpoint URLs are trimmed, then rejected when they are not `https:` (or `http:` on localhost), and a request timeout that is not a
 * positive number is rejected; both checks run after the certificate check. Layer builds succeed exactly when resolution succeeds.
 *
 * The driver reads its env record with `preserveEmptyStrings: true`, like production's no-provider path (a raw `process.env` read): Effect's
 * `fromEnvRecord` drops empty strings by default, which silently turned an empty `FLOWIN_BASE_URL` into a missing one and masked the merge bug
 * this oracle exists to catch.
 *
 * Limits: a ConfigProvider whose reads themselves fail, and PEM validity at connect time, are outside; histories use env-record providers.
 */

import type { Observation } from '@tanstack/oracles';

import { differs, oracleProperty, pass } from '@tanstack/oracles';
import * as Cause from 'effect/Cause';
import * as ConfigProvider from 'effect/ConfigProvider';
import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import * as Layer from 'effect/Layer';
import * as Redacted from 'effect/Redacted';

import * as Flowin from './index.ts';

interface OverridesData {
  readonly apiBaseUrl?: string;
  readonly ca?: string;
  readonly cert?: string;
  readonly clientId?: string;
  readonly clientSecret?: string;
  readonly key?: string;
  readonly passphrase?: string;
  readonly requestTimeoutMillis?: number;
  readonly tokenUrl?: string;
}

interface Scenario {
  readonly env: Readonly<Record<string, string>>;
  readonly name: string;
  readonly overrides: OverridesData;
}

const FULL_ENV: Readonly<Record<string, string>> = {
  FLOWIN_BASE_URL: 'https://env.example/base',
  FLOWIN_CERT: 'env-cert',
  FLOWIN_CERT_CA: 'env-ca',
  FLOWIN_CERT_KEY: 'env-key',
  FLOWIN_CLIENT_ID: 'env-id',
  FLOWIN_CLIENT_SECRET: 'env-secret',
  FLOWIN_CERT_PASSPHRASE: 'env-pass',
  FLOWIN_TOKEN_URL: 'https://env.example/token',
};

const withoutKeys = (env: Readonly<Record<string, string>>, keys: ReadonlyArray<string>): Record<string, string> => {
  const out = { ...env };
  for (const key of keys) delete out[key];
  return out;
};

const certSubsets: Array<Scenario> = [];
for (const missing of [
  ['FLOWIN_CERT'],
  ['FLOWIN_CERT_KEY'],
  ['FLOWIN_CERT_CA'],
  ['FLOWIN_CERT', 'FLOWIN_CERT_KEY'],
  ['FLOWIN_CERT', 'FLOWIN_CERT_CA'],
  ['FLOWIN_CERT_KEY', 'FLOWIN_CERT_CA'],
  ['FLOWIN_CERT', 'FLOWIN_CERT_KEY', 'FLOWIN_CERT_CA'],
]) {
  certSubsets.push({
    env: withoutKeys(FULL_ENV, missing),
    name: `missing-${missing.map(m => m.replace('FLOWIN_', '').toLowerCase()).join('-')}`,
    overrides: {},
  });
}

const SCENARIOS: ReadonlyArray<Scenario> = [
  { env: FULL_ENV, name: 'full-env', overrides: {} },
  {
    env: FULL_ENV,
    name: 'all-overrides',
    overrides: {
      apiBaseUrl: 'https://flag.example/b',
      ca: 'flag-ca',
      cert: 'flag-cert',
      clientId: 'flag-id',
      clientSecret: 'flag-secret',
      key: 'flag-key',
      passphrase: 'flag-pass',
      tokenUrl: 'https://flag.example/t',
    },
  },
  { env: {}, name: 'empty-env', overrides: {} },
  { env: { FLOWIN_CLIENT_ID: 'x' }, name: 'only-id', overrides: {} },
  { env: { FLOWIN_CLIENT_SECRET: 'x' }, name: 'only-secret', overrides: {} },
  { env: { FLOWIN_CLIENT_ID: 'x', FLOWIN_CLIENT_SECRET: 'y' }, name: 'id-secret-no-certs', overrides: {} },
  ...certSubsets,
  { env: { ...FULL_ENV, FLOWIN_CLIENT_ID: '' }, name: 'empty-env-id', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_CLIENT_SECRET: '' }, name: 'empty-env-secret', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_CERT: '' }, name: 'empty-env-cert', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_TOKEN_URL: '' }, name: 'empty-env-token-url', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_BASE_URL: '' }, name: 'empty-env-base', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_CERT_PASSPHRASE: '' }, name: 'empty-env-passphrase', overrides: {} },
  { env: FULL_ENV, name: 'empty-override-id', overrides: { clientId: '' } },
  { env: FULL_ENV, name: 'empty-override-secret', overrides: { clientSecret: '' } },
  { env: FULL_ENV, name: 'empty-override-base', overrides: { apiBaseUrl: '' } },
  { env: FULL_ENV, name: 'empty-override-token-url', overrides: { tokenUrl: '' } },
  { env: FULL_ENV, name: 'empty-override-cert', overrides: { cert: '' } },
  { env: withoutKeys(FULL_ENV, ['FLOWIN_CERT_KEY']), name: 'empty-override-key-no-env', overrides: { key: '' } },
  { env: FULL_ENV, name: 'empty-override-passphrase', overrides: { passphrase: '' } },
  { env: withoutKeys(FULL_ENV, ['FLOWIN_CLIENT_ID']), name: 'empty-override-id-no-env', overrides: { clientId: '' } },
  { env: { FLOWIN_CLIENT_ID: 'i', FLOWIN_CLIENT_SECRET: 's' }, name: 'overrides-fill-all', overrides: { ca: 'oca', cert: 'ocert', key: 'okey' } },
  {
    env: { FLOWIN_CLIENT_ID: 'i', FLOWIN_CLIENT_SECRET: 's', FLOWIN_CERT: 'c', FLOWIN_CERT_KEY: 'k', FLOWIN_CERT_CA: 'ca' },
    name: 'no-optional-env',
    overrides: {},
  },
  { env: { ...FULL_ENV, FLOWIN_BASE_URL: '   ' }, name: 'whitespace-env-base', overrides: {} },
  { env: FULL_ENV, name: 'whitespace-override-base', overrides: { apiBaseUrl: '  ' } },
  { env: { ...FULL_ENV, FLOWIN_CLIENT_ID: '   ' }, name: 'whitespace-env-id', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_BASE_URL: 'http://example.com/einvoicing' }, name: 'http-env-base', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_TOKEN_URL: 'http://example.com/token' }, name: 'http-env-token-url', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_BASE_URL: 'http://127.0.0.1:9/einvoicing' }, name: 'http-localhost-base', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_BASE_URL: 'http://localhost:9/einvoicing' }, name: 'http-localhost-name-base', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_BASE_URL: 'not a url' }, name: 'invalid-env-base', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_REQUEST_TIMEOUT_MS: 'abc' }, name: 'invalid-env-timeout', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_REQUEST_TIMEOUT_MS: '5000' }, name: 'env-timeout-ok', overrides: {} },
  { env: { ...FULL_ENV, FLOWIN_REQUEST_TIMEOUT_MS: '5000' }, name: 'override-timeout-wins', overrides: { requestTimeoutMillis: 250 } },
  { env: FULL_ENV, name: 'invalid-override-timeout', overrides: { requestTimeoutMillis: -1 } },
];

interface ResolvedConfig {
  readonly apiBaseUrl: string;
  readonly ca: string;
  readonly cert: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly key: string;
  readonly passphrase?: string;
  readonly requestTimeoutMillis?: number;
  readonly tokenUrl?: string;
}

type ModelOutcome = { readonly config: ResolvedConfig; readonly ok: true } | { readonly message: string; readonly ok: false };

const present = (value: string | undefined): string | undefined => (value === undefined || value.trim() === '' ? undefined : value);

const isLocalhost = (hostname: string): boolean => {
  const host = hostname.replace(/^\[|\]$/g, '');
  return host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '::1';
};

const endpointError = (label: string, url: string): string | undefined => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return `${label} is not a valid URL: ${url}`;
  }
  if (parsed.protocol === 'https:') return undefined;
  if (parsed.protocol === 'http:' && isLocalhost(parsed.hostname)) return undefined;
  return `${label} must use https (http is only allowed on localhost): ${url}`;
};

const modelResolve = (scenario: Scenario): ModelOutcome => {
  const envValue = (name: string): string | undefined => present(scenario.env[name]);
  const pick = (override: string | undefined, envName: string): string | undefined => present(override) ?? envValue(envName);
  const clientId = pick(scenario.overrides.clientId, 'FLOWIN_CLIENT_ID');
  const clientSecret = pick(scenario.overrides.clientSecret, 'FLOWIN_CLIENT_SECRET');
  if (clientId === undefined || clientSecret === undefined) {
    return { message: 'FLOWIN_CLIENT_ID and FLOWIN_CLIENT_SECRET are both required', ok: false };
  }
  const cert = pick(scenario.overrides.cert, 'FLOWIN_CERT');
  const key = pick(scenario.overrides.key, 'FLOWIN_CERT_KEY');
  const ca = pick(scenario.overrides.ca, 'FLOWIN_CERT_CA');
  const missing: Array<string> = [];
  if (cert === undefined) missing.push('FLOWIN_CERT');
  if (key === undefined) missing.push('FLOWIN_CERT_KEY');
  if (ca === undefined) missing.push('FLOWIN_CERT_CA');
  if (missing.length > 0) {
    return { message: `Failed to read the Flowin configuration: Expected ${missing.join(', ')} to be set`, ok: false };
  }
  const apiBaseUrl = (present(scenario.overrides.apiBaseUrl) ?? envValue('FLOWIN_BASE_URL') ?? Flowin.DEFAULT_API_BASE_URL).trim();
  const pickedTokenUrl = pick(scenario.overrides.tokenUrl, 'FLOWIN_TOKEN_URL');
  const tokenUrl = pickedTokenUrl === undefined ? undefined : pickedTokenUrl.trim();
  const badEndpoint = endpointError('FLOWIN_BASE_URL', apiBaseUrl) ?? (tokenUrl === undefined ? undefined : endpointError('FLOWIN_TOKEN_URL', tokenUrl));
  if (badEndpoint !== undefined) return { message: badEndpoint, ok: false };
  const envTimeoutRaw = envValue('FLOWIN_REQUEST_TIMEOUT_MS');
  const envTimeout = envTimeoutRaw === undefined ? undefined : Number(envTimeoutRaw.trim());
  if (scenario.overrides.requestTimeoutMillis !== undefined) {
    const timeout = scenario.overrides.requestTimeoutMillis;
    if (!Number.isFinite(timeout) || timeout <= 0) {
      return { message: 'requestTimeoutMillis must be a positive number of milliseconds', ok: false };
    }
  } else if (envTimeout !== undefined && (!Number.isFinite(envTimeout) || envTimeout <= 0)) {
    return { message: 'FLOWIN_REQUEST_TIMEOUT_MS must be a positive number of milliseconds', ok: false };
  }
  const passphrase = pick(scenario.overrides.passphrase, 'FLOWIN_CERT_PASSPHRASE');
  const requestTimeoutMillis = scenario.overrides.requestTimeoutMillis ?? envTimeout;
  return {
    config: {
      apiBaseUrl,
      ca: ca!,
      cert: cert!,
      clientId,
      clientSecret,
      key: key!,
      ...(passphrase === undefined ? {} : { passphrase }),
      ...(requestTimeoutMillis === undefined ? {} : { requestTimeoutMillis }),
      ...(tokenUrl === undefined ? {} : { tokenUrl }),
    },
    ok: true,
  };
};

const toOverrides = (data: OverridesData): Flowin.CredentialsOverrides => ({
  ...(data.apiBaseUrl === undefined ? {} : { apiBaseUrl: data.apiBaseUrl }),
  ...(data.ca === undefined ? {} : { ca: Redacted.make(data.ca) }),
  ...(data.cert === undefined ? {} : { cert: Redacted.make(data.cert) }),
  ...(data.clientId === undefined ? {} : { clientId: data.clientId }),
  ...(data.clientSecret === undefined ? {} : { clientSecret: Redacted.make(data.clientSecret) }),
  ...(data.key === undefined ? {} : { key: Redacted.make(data.key) }),
  ...(data.passphrase === undefined ? {} : { passphrase: Redacted.make(data.passphrase) }),
  ...(data.requestTimeoutMillis === undefined ? {} : { requestTimeoutMillis: data.requestTimeoutMillis }),
  ...(data.tokenUrl === undefined ? {} : { tokenUrl: data.tokenUrl }),
});

// `preserveEmptyStrings` mirrors production's raw `process.env` read: without it Effect drops empty values, and an empty
// `FLOWIN_BASE_URL` would never reach the merge (the masking bug behind issue #10's empty-env-base scenario passing).
const providerFor = (env: Readonly<Record<string, string>>) =>
  Layer.succeed(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord({ ...env }, { preserveEmptyStrings: true }));

type ObservedOutcome = { readonly config: ResolvedConfig; readonly ok: true } | { readonly message: string; readonly ok: false };

const runResolve = (scenario: Scenario): ObservedOutcome => {
  const exit = Effect.runSync(
    Flowin.resolveCredentialsConfig(toOverrides(scenario.overrides)).pipe(Effect.provide(providerFor(scenario.env)), Effect.exit)
  );
  if (Exit.isSuccess(exit)) {
    const value = exit.value;
    return {
      config: {
        apiBaseUrl: value.apiBaseUrl,
        ca: Redacted.value(value.ca),
        cert: Redacted.value(value.cert),
        clientId: value.clientId,
        clientSecret: Redacted.value(value.clientSecret),
        key: Redacted.value(value.key),
        ...(value.passphrase === undefined ? {} : { passphrase: Redacted.value(value.passphrase) }),
        ...(value.requestTimeoutMillis === undefined ? {} : { requestTimeoutMillis: value.requestTimeoutMillis }),
        ...(value.tokenUrl === undefined ? {} : { tokenUrl: value.tokenUrl }),
      },
      ok: true,
    };
  }
  const failReason = exit.cause.reasons.find(reason => Cause.isFailReason(reason));
  const failure = failReason?.error as { readonly message?: string } | undefined;
  return { message: failure?.message ?? '', ok: false };
};

const observedValueOf = (observations: ReadonlyArray<Observation>, checkpoint: string): unknown =>
  observations.find(observation => observation.checkpoint === checkpoint)?.value;

const configProperty = (id: string, statement: string, authority: string, limits: string, project: (outcome: ModelOutcome) => unknown) =>
  oracleProperty({
    id,
    law: { authority, limits, statement },
    histories: { enumerated: SCENARIOS, states: ['resolve-ok', 'resolve-error'] },
    label: history => history.name,
    model: history => project(modelResolve(history)),
    reached: history => [modelResolve(history).ok ? 'resolve-ok' : 'resolve-error'],
    driver: (history, observe) => {
      observe('resolution', runResolve(history));
    },
    check: (_history, observations, expected) => {
      const raw = observedValueOf(observations, 'resolution') as ModelOutcome;
      return differs('resolution', id, project(raw), expected) ?? pass;
    },
    calibrations: [
      {
        name: 'wrong-resolution',
        law: id,
        history: { enumerated: 0 },
        corrupt: trace =>
          trace.map(observation =>
            observation.checkpoint === 'resolution' ? { ...observation, value: { message: 'bogus', ok: false } } : observation
          ),
      },
    ],
    owns: ['src/credentials.ts#resolveCredentialsConfig'],
  });

configProperty(
  'override-precedence',
  'For every scenario, a successful resolution returns exactly the merged config: non-empty overrides win, otherwise env values, otherwise the base URL default.',
  'packages/effect-flowin/src/credentials.ts:299 the merge helper; credentials.ts:335 base URL override over env. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: empty overrides fall back like empty env values.',
  'Env-record providers only; failing providers are outside.',
  outcome => (outcome.ok ? outcome.config : 'error')
);

configProperty(
  'required-credentials-pair',
  'For every scenario missing the merged client id or secret, resolution fails with the both-required message and no other error-first outcome.',
  'packages/effect-flowin/src/credentials.ts:310 the both-required check.',
  'Certificate failures are the certificate-trio law.',
  outcome => (outcome.ok ? 'ok' : outcome.message.includes('both required') ? outcome.message : 'other-error')
);

configProperty(
  'certificate-trio',
  'For every scenario missing certificates, resolution fails listing exactly the missing cert, key, and CA labels in that order.',
  'packages/effect-flowin/src/credentials.ts:316 the certificate entries and missing-label message.',
  'PEM content is not validated at resolution time.',
  outcome => (outcome.ok ? 'ok' : outcome.message.includes('Expected') ? outcome.message : 'other-error')
);

configProperty(
  'optional-fields',
  'For every scenario, tokenUrl and passphrase keys are present exactly when a non-empty value survives merging, and the base URL is the merged or default value.',
  'packages/effect-flowin/src/credentials.ts:330 optional propagation; credentials.ts:272 the base URL default.',
  'Empty env values count as absent for every field.',
  outcome =>
    outcome.ok
      ? { apiBaseUrl: outcome.config.apiBaseUrl, passphrase: outcome.config.passphrase ?? null, tokenUrl: outcome.config.tokenUrl ?? null }
      : 'error'
);

const runBuild = (scenario: Scenario): { envBuild: string; overrideBuild: string } => {
  const buildOutcome = (layer: Layer.Layer<never>) => {
    const exit = Effect.runSync(Effect.scoped(Layer.build(layer)).pipe(Effect.provide(providerFor(scenario.env)), Effect.exit));
    if (Exit.isSuccess(exit)) return 'ok';
    const failReason = exit.cause.reasons.find(reason => Cause.isFailReason(reason));
    return (failReason?.error as { readonly message?: string } | undefined)?.message ?? 'error';
  };
  return {
    envBuild: buildOutcome(Flowin.CredentialsFromEnv as unknown as Layer.Layer<never, never>),
    overrideBuild: buildOutcome(Flowin.credentialsWithOverrides(toOverrides(scenario.overrides)) as unknown as Layer.Layer<never, never>),
  };
};

oracleProperty({
  id: 'config-layer-build',
  law: {
    statement:
      'For every scenario, building CredentialsFromEnv and credentialsWithOverrides succeeds exactly when resolution succeeds, with the same ConfigError message on failure.',
    authority: 'packages/effect-flowin/src/credentials.ts:348 layer construction over resolution; credentials.ts:358 the environment layer.',
    limits: 'Layer builds use fake certificate strings; PEM validity at connect time is outside.',
  },
  histories: { enumerated: SCENARIOS, states: ['build-ok', 'build-error'] },
  label: history => history.name,
  model: history => {
    const envOutcome = modelResolve({ ...history, overrides: {} });
    const overrideOutcome = modelResolve(history);
    return { envBuild: envOutcome.ok ? 'ok' : envOutcome.message, overrideBuild: overrideOutcome.ok ? 'ok' : overrideOutcome.message };
  },
  reached: history => [modelResolve(history).ok ? 'build-ok' : 'build-error'],
  driver: (history, observe) => {
    observe('builds', runBuild(history));
  },
  check: (_history, observations, expected) => differs('builds', 'config-layer-build', observedValueOf(observations, 'builds'), expected) ?? pass,
  calibrations: [
    {
      name: 'wrong-build-outcome',
      law: 'config-layer-build',
      history: { enumerated: 0 },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'builds' ? { ...observation, value: { envBuild: 'error', overrideBuild: 'error' } } : observation
        ),
    },
  ],
  owns: ['src/credentials.ts#credentialsWithOverrides', 'src/credentials.ts#CredentialsFromEnv'],
});
