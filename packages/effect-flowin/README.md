# @endevops/effect-flowin

Typed [Effect](https://effect.website) client for the Wolters Kluwer **Flowin** e-invoicing API.

The SDK is generated from the published Flowin OpenAPI document, then wrapped in a hand-written runtime for OAuth2 client credentials and the mutual-TLS transport the gateway requires. It is a library with no I/O beyond the calls you make: every operation returns an `Effect`.

## Features

- 35 typed operations covering suppliers, Peppol inbound and outbound documents, Zoomit documents, and B2B/B2C payments and transactions
- Typed request and response models generated from the OpenAPI schemas, including the JSON:API resource shapes
- OAuth2 client-credentials token cache, refreshed shortly before expiry and shared by concurrent calls; a 401 drops the cached token, remints, and retries the operation once
- A dedicated mutual-TLS `HttpClient`, so an ambient client is never used for Flowin calls
- A configurable per-request timeout (30s by default) so a hung endpoint fails instead of hanging the call
- Typed errors per HTTP status, plus `UnknownFlowinError` and `FlowinParseError` for anything unmodelled
- Per-operation retry defaults: reads retry transient failures with a bounded default, mutating operations are sent once unless you install a policy (`Retry.transient`, `Retry.throttling`, or your own)
- OpenTelemetry span metadata stamped into the generated model, with `flowin-api` as the system and `Flowin.*` span names

## Install

```sh
pnpm add @endevops/effect-flowin effect
```

`effect` `~4.1.7` is a peer dependency. Node.js 26 or newer is required.

## Quick start

The environment layer reads the client id, secret, and PEM client certificate:

| Variable                    | Required | Description                                            |
| --------------------------- | -------- | ------------------------------------------------------ |
| `FLOWIN_CLIENT_ID`          | yes      | OAuth2 client id                                       |
| `FLOWIN_CLIENT_SECRET`      | yes      | OAuth2 client secret                                   |
| `FLOWIN_CERT`               | yes      | Client certificate, PEM encoded                        |
| `FLOWIN_CERT_KEY`           | yes      | Private key for the client certificate, PEM encoded    |
| `FLOWIN_CERT_CA`            | yes      | Certificate authority, PEM encoded                     |
| `FLOWIN_CERT_PASSPHRASE`    | no       | Passphrase of an encrypted private key                 |
| `FLOWIN_BASE_URL`           | no       | API root; defaults to the documented integration host  |
| `FLOWIN_TOKEN_URL`          | no       | Token endpoint; defaults to `<base>/oauth2/token`      |
| `FLOWIN_REQUEST_TIMEOUT_MS` | no       | Per-request timeout in milliseconds; defaults to 30000 |

Empty or whitespace-only values count as missing everywhere (so an empty `FLOWIN_BASE_URL` resolves to the default above), and endpoint URLs must be `https:` — plain `http:` is accepted only on localhost. Both rules are checked when the layer is built.

```ts
import * as Flowin from '@endevops/effect-flowin';
import { Effect } from 'effect';

const program = Effect.gen(function* () {
  const suppliers = yield* Flowin.listSuppliers({});
  return suppliers.data;
});

program.pipe(Effect.provide(Flowin.CredentialsFromEnv), Effect.runPromise);
```

Build the layer yourself when the values come from somewhere other than the environment:

```ts
import * as Flowin from '@endevops/effect-flowin';
import { Redacted } from 'effect';

const FlowinLive = Flowin.credentials({
  clientId: 'client-id',
  clientSecret: Redacted.make('client-secret'),
  apiBaseUrl: 'https://flowin-einvoicing-int.api.wolterskluwer.cloud/einvoicing',
  ca: Redacted.make(caPem),
  cert: Redacted.make(certPem),
  key: Redacted.make(keyPem),
});
```

`credentials` mints and caches the token per layer value, so provide the same layer to every call to reuse it.

## CLI

Installing the package also installs an `effect-flowin` binary with every GET operation, grouped by domain. Results print as pretty JSON on stdout. Failures print as JSON on stderr and exit non-zero. A downloaded Peppol document is written byte-for-byte to the file given with `--output` (binary content is never printed to stdout); `--metadata` prints the document's JSON:API metadata instead. Every command and flag documents itself in `--help`; the tables below mirror that help.

| Command                                                                          | Description                                                                                 |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `suppliers list`                                                                 | List suppliers (GET /suppliers)                                                             |
| `suppliers get <id>`                                                             | Get one supplier by id (GET /suppliers/{id})                                                |
| `suppliers enrollment <id>`                                                      | Get a supplier enrollment (GET /suppliers/{id}/enrollment)                                  |
| `peppol registrations list <supplierId>`                                         | List the Peppol registrations of a supplier                                                 |
| `peppol outbound-invoices get <supplierId> <invoiceId>`                          | Get one outbound Peppol invoice                                                             |
| `peppol outbound-credit-notes get <supplierId> <creditNoteId>`                   | Get one outbound Peppol credit note                                                         |
| `peppol outbound-documents list`                                                 | List outbound Peppol documents whose status changed in a window                             |
| `peppol inbound-documents list`                                                  | List inbound Peppol documents                                                               |
| `peppol inbound-documents get <documentId>`                                      | Download one inbound Peppol document to `--output`, or print its metadata with `--metadata` |
| `peppol inbound-documents business-statuses list <documentId>`                   | List the business statuses of an inbound document                                           |
| `peppol inbound-documents business-statuses get <documentId> <businessStatusId>` | Get one business status of an inbound document                                              |
| `zoomit invoices get <supplierId> <invoiceId>`                                   | Get one Zoomit invoice                                                                      |
| `zoomit credit-notes get <supplierId> <creditNoteId>`                            | Get one Zoomit credit note                                                                  |
| `zoomit documents list`                                                          | List Zoomit documents whose status changed in a window                                      |
| `reporting b2b-transactions get <supplierId> <id>`                               | Get one B2B reporting transaction                                                           |
| `reporting b2c-transactions get <supplierId> <id>`                               | Get one B2C reporting transaction                                                           |
| `reporting b2b-payments get <supplierId> <id>`                                   | Get one B2B reporting payment                                                               |
| `reporting b2c-payments get <supplierId> <id>`                                   | Get one B2C reporting payment                                                               |

```sh
effect-flowin suppliers list --onboarding-status ONBOARDED --page-size 50
effect-flowin peppol inbound-documents list --technical-status accepted --technical-status rejected
effect-flowin peppol inbound-documents get <documentId> --format si-ubl --output invoice.xml
effect-flowin peppol inbound-documents get <documentId> --metadata
effect-flowin peppol outbound-documents list --from-status-changed 2026-01-01T00:00:00+01:00
effect-flowin reporting b2b-transactions get <supplierId> <id>
effect-flowin --help   # every group and flag
```

In this repo, build first, then run the built file: `pnpm build && pnpm cli <command>`.

Credentials come from the `FLOWIN_*` variables above by default. The global flags below override them per invocation, field by field, and can be placed anywhere after the binary name. Certificate values come from files, since a PEM block passed as a flag value would be read as more flags.

> **Warning: do not pass secrets as flag values.** `--client-secret` and `--cert-passphrase` stay available but are deprecated: an argv value is visible to every user on the machine in process listings and lands in shell history. Put secrets in files (for example `chmod 600 ./client-secret.txt`) and pass `--client-secret-file` / `--cert-passphrase-file` instead, or use the `FLOWIN_*` variables. The file flags win over the argv flags, which win over the environment; a trailing newline in a secret file is trimmed.

| Flag                     | Overrides                   | Value                                                              |
| ------------------------ | --------------------------- | ------------------------------------------------------------------ |
| `--client-id`            | `FLOWIN_CLIENT_ID`          | OAuth2 client id                                                   |
| `--client-secret-file`   | `FLOWIN_CLIENT_SECRET`      | File holding the OAuth2 client secret                              |
| `--client-secret`        | `FLOWIN_CLIENT_SECRET`      | OAuth2 client secret (deprecated: visible in process listings)     |
| `--base-url`             | `FLOWIN_BASE_URL`           | API root                                                           |
| `--token-url`            | `FLOWIN_TOKEN_URL`          | OAuth2 token endpoint                                              |
| `--request-timeout-ms`   | `FLOWIN_REQUEST_TIMEOUT_MS` | Per-request timeout, milliseconds                                  |
| `--cert-file`            | `FLOWIN_CERT`               | Client certificate file, PEM encoded                               |
| `--cert-key-file`        | `FLOWIN_CERT_KEY`           | Private key file for `--cert-file`, PEM                            |
| `--ca-file`              | `FLOWIN_CERT_CA`            | Certificate authority file, PEM encoded                            |
| `--cert-passphrase-file` | `FLOWIN_CERT_PASSPHRASE`    | File holding the passphrase of an encrypted private key            |
| `--cert-passphrase`      | `FLOWIN_CERT_PASSPHRASE`    | Passphrase of an encrypted private key (deprecated: visible in ps) |

```sh
effect-flowin --base-url https://flowin-einvoicing.api.wolterskluwer.cloud/einvoicing \
  --client-secret-file ./client-secret.txt \
  --cert-file ./cert.pem --cert-key-file ./key.pem --ca-file ./ca.pem \
  suppliers list
```

## Operations

Operations are exported from the package root. Request and response types are exported alongside them.

```ts
import * as Flowin from '@endevops/effect-flowin';
import { Effect } from 'effect';

const invoice = Effect.gen(function* () {
  const result = yield* Flowin.createPeppolOutboundInvoice({
    supplierId: 'supplier-1',
    body: peppolXml,
    integratorDocumentReference: 'invoice-2026-001',
  });
  return result.data;
});
```

Outbound invoice, credit-note, and Zoomit invoice bodies are raw Peppol XML strings. They are sent verbatim as `application/xml`; every other bodied request uses `application/vnd.api+json`.

An inbound Peppol document is fetched two ways. `getPeppolInboundDocument({ documentId })` returns its JSON:API metadata (including the available `representations`). `downloadPeppolInboundDocument({ documentId, format? })` downloads the contents as `{ contentType, bytes }`, byte-identical for XML and PDF (`factur-x`) payloads alike; `downloadPeppolInboundDocumentStream` is its streaming form, returning the body as a `BinaryStream`.

Typed status errors share their `_tag` with the core HTTP classes, so either import works with `Effect.catchTag`:

```ts
myCall.pipe(Effect.catchTag('NotFound', () => Effect.succeed(undefined)));
```

## Retries

Defaults depend on the operation class, so an ambiguous failure (a timeout or 5xx after Flowin committed) cannot silently duplicate a resource:

- **Reads** — every GET, plus the POST searches `createPeppolCustomerSearch`, `createZoomitCustomerSearch`, and `searchPeppolOutboundDocuments` — keep the core bounded default: transient errors only, at most 2 retries (3 attempts), full jitter, from a shared retry budget.
- **Mutating operations** (supplier create/update/delete, Peppol and Zoomit document creation, business-status creation, B2B/B2C payment and transaction creation) are sent **exactly once per policy attempt** by default — the one exception is the protocol's single resend after a 401, which happens inside the call before the server has acted on the request (see [Timeouts and authentication failures](#timeouts-and-authentication-failures)). There is no automatic retry unless you install a policy.

Installing a policy overrides the defaults for every call below it:

```ts
import * as Flowin from '@endevops/effect-flowin';

myCall.pipe(Flowin.Retry.transient); // retry transient failures indefinitely
myCall.pipe(Flowin.Retry.throttling); // retry throttling responses indefinitely
myCall.pipe(Flowin.Retry.none); // disable automatic retries
```

`Retry.transient` and `Retry.throttling` are indefinite today: the backoff delay caps at 5 seconds, but neither sets a retry limit nor a budget, so a persistently failing call never gives up. Prefer your own bounded policy (`Retry.policy`) for anything unattended.

Peppol outbound invoice and credit-note creation send the `Flowin-Integrator-Document-Reference` header as a stable per-call reference: if you omit `integratorDocumentReference`, the SDK fills it with a fresh UUID once per call and sends the same value on every retry; a value you pass is sent unchanged. That makes a lost response recoverable — search the reference with `searchPeppolOutboundDocuments` — but it is not server-side deduplication: Flowin creates a new document on resubmission and reassigns the reference to it. Prefer passing your own reference when you need to correlate documents across systems. No mutating Flowin operation dedupes on a client-supplied key, so a policy that retries them — `Retry.transient` above all — can create a duplicate supplier, payment, or document; bound those retries or avoid them.

## Timeouts and authentication failures

Every API operation attempt through the protocol's call path is bounded by a per-request timeout: 30 seconds (`DEFAULT_REQUEST_TIMEOUT_MS`) unless you set `requestTimeoutMillis` on the credentials config, `FLOWIN_REQUEST_TIMEOUT_MS`, or `--request-timeout-ms`. (The protocol's stream path is not wrapped; no generated operation streams today.) A request that runs past it fails with `FlowinRequestTimedOut` instead of hanging. That error is transient-retryable, so reads get the bounded default retries (each attempt bounded again), while mutating operations keep their single default attempt. The token mint has its own 60 second limit (`FlowinTokenRequestTimedOut`), which is deliberately not retryable — it bounds the single-flight mint itself, and a later call mints afresh. Token response bodies are size-capped: a success body past `MAX_TOKEN_RESPONSE_BYTES` (16384) fails the mint as invalid, and a failed token reply keeps only a `MAX_TOKEN_ERROR_BODY_BYTES` (512) excerpt, marked `…[truncated]` when cut, on its error.

If Flowin answers an operation with a 401, the cached token is dropped, a fresh one is minted, and the operation is resent exactly once inside the protocol call (safe even for mutating operations: the server rejected the request before acting on it). Because the resend lives inside the call, it doubles the sends per retry-policy attempt — the default mutating policy therefore sends twice in total on a 401, and a caller policy that retries regardless of classification can send more. A second 401 fails with `FlowinAuthenticationError` — the credentials, client certificate, or token are being rejected, which is distinct from another 4xx — and core's policies do not retry it.

## Regenerating the client

`src/services/` is generated and must not be hand-edited. The pipeline is:

1. `spec/openapi.json` is the upstream Flowin OpenAPI document.
2. `scripts/convert.ts` converts it to a Smithy model in `.generated-specs/` (gitignored) and applies `patches/*.patch.json`.
3. `scripts/generate.ts` compiles that model into `src/services/`.

```sh
git submodule update --init   # fetch vendor/distilled, the shared codegen
pnpm install
pnpm generate                 # convert + generate
pnpm convert                  # convert only
```

The converter and compiler are the shared distilled codegen, vendored as the `vendor/distilled` git submodule. Patches correct what the converter cannot express: raw XML bodies, raw document responses, and the optional `Flowin-Integrator-Document-Reference` header. Change the model with a patch, not by editing the generated TypeScript.

The generation scripts set telemetry explicitly (`flowin-api`, `Flowin.*`, `flowin.*` labels) because the converter's defaults derive span names from the npm package name.

## Scripts

```sh
pnpm -C ../.. check  # format + lint (root-level; this package has no check script)
pnpm typecheck
pnpm test
pnpm build
pnpm fallow     # dead code, duplication, complexity, dependencies
```

Tests are colocated as `src/*.spec.ts`. See [AGENTS.md](../../AGENTS.md) for contributor notes. Published tarballs ship `dist/` and the TypeScript sources under `src/` because the `development` export condition resolves to `./src/index.ts`; `*.spec.ts` suites and `*.oracle.property.test.ts` oracle suites are excluded from the published `files`. The `development` condition is declared in the source manifest for workspace and tooling resolution; `publishConfig` replaces `exports` in the published manifest, leaving it dist-only, and shipping `src/` is deliberate.

## License

[MIT](./LICENSE) © Endevops
