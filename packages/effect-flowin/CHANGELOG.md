## 0.1.4 (2026-12-30)

### 🔥 Performance

- **effect-flowin:** annotate pure constructors for tree-shaking ([a0baba2](https://github.com/Endevops/effect/commit/a0baba2))

### ❤️ Thank You

- Floryan Simar

## 0.1.3 (2026-12-29)

### 🩹 Fixes

- **effect-flowin:** read FLOWIN_CERT from its co-located env node ([6ffee30](https://github.com/Endevops/effect/commit/6ffee30))

### ❤️ Thank You

- Floryan Simar

## 0.1.2 (2026-12-25)

### 🩹 Fixes

- **effect-flowin:** keep tilde literal in token Basic credentials ([591b52b](https://github.com/Endevops/effect/commit/591b52b))

## 0.1.1 (2026-12-24)

### 🩹 Fixes

- bump effect to 4.2.1 and distilled core to rc.24 ([c4f97ec](https://github.com/Endevops/effect/commit/c4f97ec))

## 0.1.0 (2026-12-24)

### 🚀 Features

- **oxlint-config:** enforce Effect namespace imports and module docs ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3))
- **cli:** use pretty console errors outside agent runs ([693c416](https://github.com/Endevops/effect/commit/693c416))
- **cli:** print failure causes as structured JSON on stderr ([0b2a380](https://github.com/Endevops/effect/commit/0b2a380))
- **oxlint-config:** cover effect/cli and platform-node in prefer-effect-pipe ([e6bda03](https://github.com/Endevops/effect/commit/e6bda03))
- **effect-flowin:** let CLI flags override credentials ([d7c7d67](https://github.com/Endevops/effect/commit/d7c7d67))
- **effect-flowin:** add CLI for all GET operations ([12c8a31](https://github.com/Endevops/effect/commit/12c8a31))
- ⚠️  **credentials:** include token response body in errors ([ccd7dc2](https://github.com/Endevops/effect/commit/ccd7dc2))
- ⚠️  **credentials:** prefix token errors and split 5xx ([e716093](https://github.com/Endevops/effect/commit/e716093))
- ⚠️  **credentials:** split token errors by failure kind ([afdbc85](https://github.com/Endevops/effect/commit/afdbc85))
- **oxlint-config:** add prefer-option and adopt Option across the codebase ([41aaddd](https://github.com/Endevops/effect/commit/41aaddd))
- **oxlint-config:** extract Effect rules and apply them workspace-wide ([0b8bb17](https://github.com/Endevops/effect/commit/0b8bb17))

### 🩹 Fixes

- ⚠️  **effect-flowin:** harden Flowin auth transport and config ([03ce10a](https://github.com/Endevops/effect/commit/03ce10a))
- ⚠️  **effect-flowin:** make inbound Peppol downloads binary-safe ([0cc5cca](https://github.com/Endevops/effect/commit/0cc5cca))
- **effect-flowin:** fall through on empty secret files ([d2e2b8f](https://github.com/Endevops/effect/commit/d2e2b8f))
- ⚠️  **effect-flowin:** fix CLI entrypoints and move secrets to files ([12b57a4](https://github.com/Endevops/effect/commit/12b57a4))
- **effect-flowin:** encode validity years from 2050 as GeneralizedTime ([156f6bf](https://github.com/Endevops/effect/commit/156f6bf))
- ⚠️  **effect-flowin:** send mutating operations once by default ([04e729b](https://github.com/Endevops/effect/commit/04e729b))
- correcting findings from lint ([7b7be7e](https://github.com/Endevops/effect/commit/7b7be7e))
- formatted changelog ([1473af5](https://github.com/Endevops/effect/commit/1473af5))
- **effect-flowin:** satisfy the remaining Effect lint rules ([6c93e0b](https://github.com/Endevops/effect/commit/6c93e0b))

### ⚠️  Breaking Changes

- **effect-flowin:** harden Flowin auth transport and config  ([03ce10a](https://github.com/Endevops/effect/commit/03ce10a))
  the Credentials service is now
  { resolve, invalidate, requestTimeoutMillis? } instead of a bare
  Effect; makeClientCredentials and credentials() can fail layer build
  with ConfigError; webhookKeys layer error widens with ConfigError;
  token error bodies are truncated to a marked 512-byte excerpt.
  Refs #10
- **effect-flowin:** make inbound Peppol downloads binary-safe  ([0cc5cca](https://github.com/Endevops/effect/commit/0cc5cca))
  getPeppolInboundDocument({ documentId, format? })
  previously returned the document contents as a string; it now returns
  the typed metadata and takes no format. Use
  downloadPeppolInboundDocument for the contents. The CLI
  peppol inbound-documents get now requires --output (download) or
  --metadata instead of printing the document to stdout.
- **effect-flowin:** fix CLI entrypoints and move secrets to files  ([12b57a4](https://github.com/Endevops/effect/commit/12b57a4))
  the installed binary is renamed from flowin-cli to
  effect-flowin; update scripts that invoke flowin-cli.
- **effect-flowin:** send mutating operations once by default  ([04e729b](https://github.com/Endevops/effect/commit/04e729b))
  mutating Flowin operations no longer retry by default;
  install a Retry policy to restore retries. Peppol outbound document
  creation now always sends a Flowin-Integrator-Document-Reference header
  (auto-filled UUID when the caller omits it).
  Refs #5
- **credentials:** include token response body in errors  ([ccd7dc2](https://github.com/Endevops/effect/commit/ccd7dc2))
  FlowinTokenRequestRejected and FlowinTokenRequestServerError
  constructors gain a required body field.
- **credentials:** prefix token errors and split 5xx  ([e716093](https://github.com/Endevops/effect/commit/e716093))
  token error classes and _tags renamed with a Flowin prefix;
  5xx token responses now fail with FlowinTokenRequestServerError.
- **credentials:** split token errors by failure kind  ([afdbc85](https://github.com/Endevops/effect/commit/afdbc85))
  TokenRequestFailed is removed. Catch the per-kind errors
  (TokenRequestNetworkError, TokenRequestRejected, TokenResponseUnreadable,
  TokenResponseInvalid, TokenRequestTimedOut) via the CredentialsError union.

### ❤️ Thank You

- Floryan Simar

## 0.3.0 (2026-12-24)

### 🚀 Features

- **oxlint-config:** enforce Effect namespace imports and module docs ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3))
- **cli:** use pretty console errors outside agent runs ([693c416](https://github.com/Endevops/effect/commit/693c416))
- **cli:** print failure causes as structured JSON on stderr ([0b2a380](https://github.com/Endevops/effect/commit/0b2a380))
- **oxlint-config:** cover effect/cli and platform-node in prefer-effect-pipe ([e6bda03](https://github.com/Endevops/effect/commit/e6bda03))
- **effect-flowin:** let CLI flags override credentials ([d7c7d67](https://github.com/Endevops/effect/commit/d7c7d67))
- **effect-flowin:** add CLI for all GET operations ([12c8a31](https://github.com/Endevops/effect/commit/12c8a31))
- ⚠️  **credentials:** include token response body in errors ([ccd7dc2](https://github.com/Endevops/effect/commit/ccd7dc2))
- ⚠️  **credentials:** prefix token errors and split 5xx ([e716093](https://github.com/Endevops/effect/commit/e716093))
- ⚠️  **credentials:** split token errors by failure kind ([afdbc85](https://github.com/Endevops/effect/commit/afdbc85))
- **oxlint-config:** add prefer-option and adopt Option across the codebase ([41aaddd](https://github.com/Endevops/effect/commit/41aaddd))
- **oxlint-config:** extract Effect rules and apply them workspace-wide ([0b8bb17](https://github.com/Endevops/effect/commit/0b8bb17))

### 🩹 Fixes

- ⚠️  **effect-flowin:** harden Flowin auth transport and config ([03ce10a](https://github.com/Endevops/effect/commit/03ce10a))
- ⚠️  **effect-flowin:** make inbound Peppol downloads binary-safe ([0cc5cca](https://github.com/Endevops/effect/commit/0cc5cca))
- **effect-flowin:** fall through on empty secret files ([d2e2b8f](https://github.com/Endevops/effect/commit/d2e2b8f))
- ⚠️  **effect-flowin:** fix CLI entrypoints and move secrets to files ([12b57a4](https://github.com/Endevops/effect/commit/12b57a4))
- **effect-flowin:** encode validity years from 2050 as GeneralizedTime ([156f6bf](https://github.com/Endevops/effect/commit/156f6bf))
- ⚠️  **effect-flowin:** send mutating operations once by default ([04e729b](https://github.com/Endevops/effect/commit/04e729b))
- correcting findings from lint ([7b7be7e](https://github.com/Endevops/effect/commit/7b7be7e))
- formatted changelog ([1473af5](https://github.com/Endevops/effect/commit/1473af5))
- **effect-flowin:** satisfy the remaining Effect lint rules ([6c93e0b](https://github.com/Endevops/effect/commit/6c93e0b))

### ⚠️  Breaking Changes

- **effect-flowin:** harden Flowin auth transport and config  ([03ce10a](https://github.com/Endevops/effect/commit/03ce10a))
  the Credentials service is now
  { resolve, invalidate, requestTimeoutMillis? } instead of a bare
  Effect; makeClientCredentials and credentials() can fail layer build
  with ConfigError; webhookKeys layer error widens with ConfigError;
  token error bodies are truncated to a marked 512-byte excerpt.
  Refs #10
- **effect-flowin:** make inbound Peppol downloads binary-safe  ([0cc5cca](https://github.com/Endevops/effect/commit/0cc5cca))
  getPeppolInboundDocument({ documentId, format? })
  previously returned the document contents as a string; it now returns
  the typed metadata and takes no format. Use
  downloadPeppolInboundDocument for the contents. The CLI
  peppol inbound-documents get now requires --output (download) or
  --metadata instead of printing the document to stdout.
- **effect-flowin:** fix CLI entrypoints and move secrets to files  ([12b57a4](https://github.com/Endevops/effect/commit/12b57a4))
  the installed binary is renamed from flowin-cli to
  effect-flowin; update scripts that invoke flowin-cli.
- **effect-flowin:** send mutating operations once by default  ([04e729b](https://github.com/Endevops/effect/commit/04e729b))
  mutating Flowin operations no longer retry by default;
  install a Retry policy to restore retries. Peppol outbound document
  creation now always sends a Flowin-Integrator-Document-Reference header
  (auto-filled UUID when the caller omits it).
  Refs #5
- **credentials:** include token response body in errors  ([ccd7dc2](https://github.com/Endevops/effect/commit/ccd7dc2))
  FlowinTokenRequestRejected and FlowinTokenRequestServerError
  constructors gain a required body field.
- **credentials:** prefix token errors and split 5xx  ([e716093](https://github.com/Endevops/effect/commit/e716093))
  token error classes and _tags renamed with a Flowin prefix;
  5xx token responses now fail with FlowinTokenRequestServerError.
- **credentials:** split token errors by failure kind  ([afdbc85](https://github.com/Endevops/effect/commit/afdbc85))
  TokenRequestFailed is removed. Catch the per-kind errors
  (TokenRequestNetworkError, TokenRequestRejected, TokenResponseUnreadable,
  TokenResponseInvalid, TokenRequestTimedOut) via the CredentialsError union.

### ❤️ Thank You

- Floryan Simar