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
  flag: Flag.String('client-id').pipe(Flag.withDescription('OAuth2 client id (overrides FLOWIN_CLIENT_ID)'), Flag.optional),
});

/**
 * @description Global setting flag for the OAuth2 client secret. Overrides `FLOWIN_CLIENT_SECRET`. Deprecated: an argv value is visible in process
 * listings and shell history; prefer {@link clientSecretFileSetting}.
 */
export const clientSecretSetting = GlobalFlag.Setting('clientSecret')({
  flag: Flag.Redacted('client-secret').pipe(
    Flag.withDescription(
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
  flag: Flag.FileText('client-secret-file').pipe(
    Flag.withDescription('Path to the file holding the OAuth2 client secret (overrides FLOWIN_CLIENT_SECRET and --client-secret)'),
    Flag.optional
  ),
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
 * @description Global setting flag for the per-request timeout. Overrides `FLOWIN_REQUEST_TIMEOUT_MS`.
 */
export const requestTimeoutSetting = GlobalFlag.Setting('requestTimeoutMillis')({
  flag: Flag.Int('request-timeout-ms').pipe(
    Flag.withDescription('Per-request timeout in milliseconds (overrides FLOWIN_REQUEST_TIMEOUT_MS)'),
    Flag.optional
  ),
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
 * @description Global setting flag for the passphrase of an encrypted private key. Overrides `FLOWIN_CERT_PASSPHRASE`. Deprecated: an argv value is
 * visible in process listings and shell history; prefer {@link certPassphraseFileSetting}.
 */
export const certPassphraseSetting = GlobalFlag.Setting('certPassphrase')({
  flag: Flag.Redacted('cert-passphrase').pipe(
    Flag.withDescription(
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
  flag: Flag.FileText('cert-passphrase-file').pipe(
    Flag.withDescription(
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
