/**
 * @description Shared CLI flags and arguments: the global credential override flags and the flags/arguments shared by command groups.
 */

import * as Argument from 'effect/cli/Argument';
import * as Flag from 'effect/cli/Flag';
import * as GlobalFlag from 'effect/cli/GlobalFlag';

/**
 * @description Global setting flag for the OAuth2 client id. Overrides `FLOWIN_CLIENT_ID`.
 */
export const clientIdSetting = GlobalFlag.Setting('clientId')({
  flag: /*@__PURE__*/ Flag.String('client-id').pipe(Flag.withDescription('OAuth2 client id (overrides FLOWIN_CLIENT_ID)'), Flag.optional),
});

/**
 * @description Global setting flag for the OAuth2 client secret. Overrides `FLOWIN_CLIENT_SECRET`. Deprecated: an argv value is visible in process
 * listings and shell history; prefer {@link clientSecretFileSetting}.
 */
export const clientSecretSetting = GlobalFlag.Setting('clientSecret')({
  flag: /*@__PURE__*/ Flag.Redacted('client-secret').pipe(
    /*@__PURE__*/ Flag.withDescription(
      'OAuth2 client secret (overrides FLOWIN_CLIENT_SECRET; deprecated, visible in process listings: prefer --client-secret-file)'
    ),
    Flag.optional
  ),
});

/**
 * @description Global setting flag for the file holding the OAuth2 client secret. Overrides `FLOWIN_CLIENT_SECRET` and `--client-secret`; a trailing
 * newline in the file is trimmed.
 */
export const clientSecretFileSetting = GlobalFlag.Setting('clientSecretFile')({
  flag: /*@__PURE__*/ Flag.FileText('client-secret-file').pipe(
    /*@__PURE__*/ Flag.withDescription('Path to the file holding the OAuth2 client secret (overrides FLOWIN_CLIENT_SECRET and --client-secret)'),
    Flag.optional
  ),
});

/**
 * @description Global setting flag for the API root. Overrides `FLOWIN_BASE_URL`.
 */
export const baseUrlSetting = GlobalFlag.Setting('apiBaseUrl')({
  flag: /*@__PURE__*/ Flag.String('base-url').pipe(/*@__PURE__*/ Flag.withDescription('API root (overrides FLOWIN_BASE_URL)'), Flag.optional),
});

/**
 * @description Global setting flag for the token endpoint. Overrides `FLOWIN_TOKEN_URL`; defaults to `<base-url>/oauth2/token`.
 */
export const tokenUrlSetting = GlobalFlag.Setting('tokenUrl')({
  flag: /*@__PURE__*/ Flag.String('token-url').pipe(Flag.withDescription('OAuth2 token endpoint (overrides FLOWIN_TOKEN_URL)'), Flag.optional),
});

/**
 * @description Global setting flag for the per-request timeout. Overrides `FLOWIN_REQUEST_TIMEOUT_MS`.
 */
export const requestTimeoutSetting = GlobalFlag.Setting('requestTimeoutMillis')({
  flag: /*@__PURE__*/ Flag.Int('request-timeout-ms').pipe(
    /*@__PURE__*/ Flag.withDescription('Per-request timeout in milliseconds (overrides FLOWIN_REQUEST_TIMEOUT_MS)'),
    Flag.optional
  ),
});

/**
 * @description Global setting flag for the client certificate file, PEM encoded. Overrides `FLOWIN_CERT`.
 */
export const certSetting = GlobalFlag.Setting('cert')({
  flag: /*@__PURE__*/ Flag.FileText('cert-file').pipe(
    /*@__PURE__*/ Flag.withDescription('Path to the client certificate file, PEM encoded (overrides FLOWIN_CERT)'),
    Flag.optional
  ),
});

/**
 * @description Global setting flag for the client certificate private key file, PEM encoded. Overrides `FLOWIN_CERT_KEY`.
 */
export const certKeySetting = GlobalFlag.Setting('certKey')({
  flag: /*@__PURE__*/ Flag.FileText('cert-key-file').pipe(
    /*@__PURE__*/ Flag.withDescription('Path to the private key file for --cert-file, PEM encoded (overrides FLOWIN_CERT_KEY)'),
    Flag.optional
  ),
});

/**
 * @description Global setting flag for the certificate authority file, PEM encoded. Overrides `FLOWIN_CERT_CA`.
 */
export const caSetting = GlobalFlag.Setting('ca')({
  flag: /*@__PURE__*/ Flag.FileText('ca-file').pipe(
    /*@__PURE__*/ Flag.withDescription('Path to the certificate authority file, PEM encoded (overrides FLOWIN_CERT_CA)'),
    Flag.optional
  ),
});

/**
 * @description Global setting flag for the passphrase of an encrypted private key. Overrides `FLOWIN_CERT_PASSPHRASE`. Deprecated: an argv value is
 * visible in process listings and shell history; prefer {@link certPassphraseFileSetting}.
 */
export const certPassphraseSetting = GlobalFlag.Setting('certPassphrase')({
  flag: /*@__PURE__*/ Flag.Redacted('cert-passphrase').pipe(
    /*@__PURE__*/ Flag.withDescription(
      'Passphrase of an encrypted private key (overrides FLOWIN_CERT_PASSPHRASE; deprecated, visible in process listings: prefer --cert-passphrase-file)'
    ),
    Flag.optional
  ),
});

/**
 * @description Global setting flag for the file holding the passphrase of an encrypted private key. Overrides `FLOWIN_CERT_PASSPHRASE` and
 * `--cert-passphrase`; a trailing newline in the file is trimmed.
 */
export const certPassphraseFileSetting = GlobalFlag.Setting('certPassphraseFile')({
  flag: /*@__PURE__*/ Flag.FileText('cert-passphrase-file').pipe(
    /*@__PURE__*/ Flag.withDescription(
      'Path to the file holding the passphrase of an encrypted private key (overrides FLOWIN_CERT_PASSPHRASE and --cert-passphrase)'
    ),
    Flag.optional
  ),
});

/**
 * @description Every credential override flag, registered on the root command with `Command.withGlobalFlags`.
 */
export const credentialSettings = [
  clientIdSetting,
  clientSecretSetting,
  clientSecretFileSetting,
  baseUrlSetting,
  tokenUrlSetting,
  requestTimeoutSetting,
  certSetting,
  certKeySetting,
  caSetting,
  certPassphraseSetting,
  certPassphraseFileSetting,
] as const;

export type CredentialSettingIds = GlobalFlag.Setting.Identifier<(typeof credentialSettings)[number]['id']>;

/**
 * @description The flags both document-list commands take: the required status-change window, an optional supplier filter, and paging.
 */
export const statusChangedFlags = {
  fromStatusChanged: /*@__PURE__*/ Flag.String('from-status-changed').pipe(
    /*@__PURE__*/ Flag.withDescription('Start of the status-change window, ISO 8601 with offset (required, within 7 days of the end)')
  ),
  pageNumber: /*@__PURE__*/ Flag.Int('page-number').pipe(/*@__PURE__*/ Flag.withDescription('Page number (page[number])'), Flag.optional),
  pageSize: /*@__PURE__*/ Flag.Int('page-size').pipe(/*@__PURE__*/ Flag.withDescription('Page size, 1-2000 (page[size])'), Flag.optional),
  supplierId: /*@__PURE__*/ Flag.String('supplier-id').pipe(Flag.withDescription('Only documents of this supplier (UUID)'), Flag.optional),
  toStatusChanged: /*@__PURE__*/ Flag.String('to-status-changed').pipe(Flag.withDescription('End of the status-change window'), Flag.optional),
};

/**
 * @description Positional argument for the supplier (end user) UUID most commands take.
 */
export const supplierIdArgument = /*@__PURE__*/ Argument.String('supplierId').pipe(Argument.withDescription('UUID of the supplier (end user)'));

/**
 * @description Positional argument for an inbound Peppol document UUID.
 */
export const documentIdArgument = /*@__PURE__*/ Argument.String('documentId').pipe(Argument.withDescription('UUID of the inbound Peppol document'));
