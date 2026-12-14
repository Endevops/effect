import type * as HttpClient from 'effect/http/HttpClient';

/**
 * @description Shared plumbing for the CLI command groups: global credential flags, run one Flowin GET operation and print its result as pretty JSON
 * on stdout. A raw string result (a downloaded Peppol document) is printed verbatim instead. Command factories take no layer: handlers read the
 * global credential settings, which override the `FLOWIN_*` environment (see `credentialsWithOverrides`).
 */
import { Console, Effect, Option, Predicate, Redacted, Schema } from 'effect';
import * as Argument from 'effect/cli/Argument';
import * as Flag from 'effect/cli/Flag';
import * as GlobalFlag from 'effect/cli/GlobalFlag';

import type { Credentials, CredentialsOverrides, FlowinHttpClient } from '#/credentials.ts';
import type { ConfigError } from '#/errors.ts';

import { credentialsWithOverrides } from '#/credentials.ts';

/**
 * @description Global setting flag for the OAuth2 client id. Overrides `FLOWIN_CLIENT_ID`.
 */
export const clientIdSetting = GlobalFlag.Setting('clientId')({
  flag: Flag.String('client-id').pipe(Flag.withDescription('OAuth2 client id (overrides FLOWIN_CLIENT_ID)'), Flag.optional),
});

/**
 * @description Global setting flag for the OAuth2 client secret. Overrides `FLOWIN_CLIENT_SECRET`.
 */
export const clientSecretSetting = GlobalFlag.Setting('clientSecret')({
  flag: Flag.Redacted('client-secret').pipe(Flag.withDescription('OAuth2 client secret (overrides FLOWIN_CLIENT_SECRET)'), Flag.optional),
});

/**
 * @description Global setting flag for the API root. Overrides `FLOWIN_BASE_URL`.
 */
export const baseUrlSetting = GlobalFlag.Setting('apiBaseUrl')({
  flag: Flag.String('base-url').pipe(Flag.withDescription('API root (overrides FLOWIN_BASE_URL)'), Flag.optional),
});

/**
 * @description Global setting flag for the token endpoint. Overrides `FLOWIN_TOKEN_URL`; defaults to `<base-url>/oauth2/token`.
 */
export const tokenUrlSetting = GlobalFlag.Setting('tokenUrl')({
  flag: Flag.String('token-url').pipe(Flag.withDescription('OAuth2 token endpoint (overrides FLOWIN_TOKEN_URL)'), Flag.optional),
});

/**
 * @description Global setting flag for the client certificate file, PEM encoded. Overrides `FLOWIN_CERT`.
 */
export const certSetting = GlobalFlag.Setting('cert')({
  flag: Flag.FileText('cert-file').pipe(
    Flag.withDescription('Path to the client certificate file, PEM encoded (overrides FLOWIN_CERT)'),
    Flag.optional
  ),
});

/**
 * @description Global setting flag for the client certificate private key file, PEM encoded. Overrides `FLOWIN_CERT_KEY`.
 */
export const certKeySetting = GlobalFlag.Setting('certKey')({
  flag: Flag.FileText('cert-key-file').pipe(
    Flag.withDescription('Path to the private key file for --cert-file, PEM encoded (overrides FLOWIN_CERT_KEY)'),
    Flag.optional
  ),
});

/**
 * @description Global setting flag for the certificate authority file, PEM encoded. Overrides `FLOWIN_CERT_CA`.
 */
export const caSetting = GlobalFlag.Setting('ca')({
  flag: Flag.FileText('ca-file').pipe(
    Flag.withDescription('Path to the certificate authority file, PEM encoded (overrides FLOWIN_CERT_CA)'),
    Flag.optional
  ),
});

/**
 * @description Global setting flag for the passphrase of an encrypted private key. Overrides `FLOWIN_CERT_PASSPHRASE`.
 */
export const certPassphraseSetting = GlobalFlag.Setting('certPassphrase')({
  flag: Flag.Redacted('cert-passphrase').pipe(
    Flag.withDescription('Passphrase of an encrypted private key (overrides FLOWIN_CERT_PASSPHRASE)'),
    Flag.optional
  ),
});

/**
 * @description Every credential override flag, registered on the root command with `Command.withGlobalFlags`.
 */
export const credentialSettings = [
  clientIdSetting,
  clientSecretSetting,
  baseUrlSetting,
  tokenUrlSetting,
  certSetting,
  certKeySetting,
  caSetting,
  certPassphraseSetting,
] as const;

export type CredentialSettingIds = GlobalFlag.Setting.Identifier<(typeof credentialSettings)[number]['id']>;

const encodeJson = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown, { space: 2 }));

/**
 * @description The flags both document-list commands take: the required status-change window, an optional supplier filter, and paging.
 */
export const statusChangedFlags = {
  fromStatusChanged: Flag.String('from-status-changed').pipe(
    Flag.withDescription('Start of the status-change window, ISO 8601 with offset (required, within 7 days of the end)')
  ),
  pageNumber: Flag.Int('page-number').pipe(Flag.withDescription('Page number (page[number])'), Flag.optional),
  pageSize: Flag.Int('page-size').pipe(Flag.withDescription('Page size, 1-2000 (page[size])'), Flag.optional),
  supplierId: Flag.String('supplier-id').pipe(Flag.withDescription('Only documents of this supplier (UUID)'), Flag.optional),
  toStatusChanged: Flag.String('to-status-changed').pipe(Flag.withDescription('End of the status-change window'), Flag.optional),
};

/**
 * @description Positional argument for the supplier (end user) UUID most commands take.
 */
export const supplierIdArgument = Argument.String('supplierId').pipe(Argument.withDescription('UUID of the supplier (end user)'));

/**
 * @description Positional argument for an inbound Peppol document UUID.
 */
export const documentIdArgument = Argument.String('documentId').pipe(Argument.withDescription('UUID of the inbound Peppol document'));

const readOverrides = Effect.gen(function* () {
  const clientId = yield* clientIdSetting;
  const clientSecret = yield* clientSecretSetting;
  const apiBaseUrl = yield* baseUrlSetting;
  const tokenUrl = yield* tokenUrlSetting;
  const cert = yield* certSetting;
  const key = yield* certKeySetting;
  const ca = yield* caSetting;
  const passphrase = yield* certPassphraseSetting;
  const overrides: CredentialsOverrides = {
    clientId: Option.getOrUndefined(clientId),
    clientSecret: Option.getOrUndefined(clientSecret),
    apiBaseUrl: Option.getOrUndefined(apiBaseUrl),
    tokenUrl: Option.getOrUndefined(tokenUrl),
    cert: cert.pipe(
      Option.map(value => Redacted.make(value)),
      Option.getOrUndefined
    ),
    key: key.pipe(
      Option.map(value => Redacted.make(value)),
      Option.getOrUndefined
    ),
    ca: ca.pipe(
      Option.map(value => Redacted.make(value)),
      Option.getOrUndefined
    ),
    passphrase: Option.getOrUndefined(passphrase),
  };
  return overrides;
});

const errorText = (error: unknown) =>
  Effect.gen(function* () {
    const body = Predicate.isObject(error) ? { ...error, message: error instanceof Error ? error.message : undefined } : { message: String(error) };
    return yield* encodeJson(body);
  }).pipe(Effect.orElseSucceed(() => String(error)));

/**
 * @description Run `effect` (one generated GET operation) on credentials resolved from the global credential flags over the `FLOWIN_*` environment,
 * then print the result as JSON on stdout. Failures (typed API errors, token and config errors) are printed as JSON on stderr and fail, so the
 * process exits non-zero with stdout clean.
 */
export const call = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<
  void,
  E | ConfigError | Schema.SchemaError,
  Exclude<R, Credentials | FlowinHttpClient | HttpClient.HttpClient> | CredentialSettingIds
> =>
  Effect.gen(function* () {
    const overrides = yield* readOverrides;
    // oxlint-disable-next-line effecttsgo/strict-effect-provide -- leaf CLI handlers are the entry point; providing credentials here, after flag parsing, keeps --help working without any FLOWIN_* set
    const result = yield* effect.pipe(Effect.provide(credentialsWithOverrides(overrides)));
    const text = typeof result === 'string' ? result : yield* encodeJson(result);
    yield* Console.log(text);
  }).pipe(
    Effect.matchEffect({
      onFailure: error =>
        Effect.gen(function* () {
          const text = yield* errorText(error);
          yield* Console.error(text);
          return yield* Effect.fail(error);
        }),
      onSuccess: () => Effect.void,
    })
  );
