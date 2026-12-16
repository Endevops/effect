# Changelog

## [3.0.0](https://github.com/Endevops/effect/compare/effect-flowin-v2.0.1...effect-flowin-v3.0.0) (2026-12-16)


### ⚠ BREAKING CHANGES

* **effect-flowin:** the Credentials service is now { resolve, invalidate, requestTimeoutMillis? } instead of a bare Effect; makeClientCredentials and credentials() can fail layer build with ConfigError; webhookKeys layer error widens with ConfigError; token error bodies are truncated to a marked 512-byte excerpt.
* **effect-flowin:** getPeppolInboundDocument({ documentId, format? }) previously returned the document contents as a string; it now returns the typed metadata and takes no format. Use downloadPeppolInboundDocument for the contents. The CLI peppol inbound-documents get now requires --output (download) or --metadata instead of printing the document to stdout.
* **effect-flowin:** the installed binary is renamed from flowin-cli to effect-flowin; update scripts that invoke flowin-cli.
* **effect-flowin:** mutating Flowin operations no longer retry by default; install a Retry policy to restore retries. Peppol outbound document creation now always sends a Flowin-Integrator-Document-Reference header (auto-filled UUID when the caller omits it).

### Bug Fixes

* **effect-flowin:** encode validity years from 2050 as GeneralizedTime (@TheYoxy) ([156f6bf](https://github.com/Endevops/effect/commit/156f6bf3e5920517e1b104ab7cdcd3770a6be97b)), refs [#20](https://github.com/Endevops/effect/issues/20)
* **effect-flowin:** fall through on empty secret files (@TheYoxy) ([d2e2b8f](https://github.com/Endevops/effect/commit/d2e2b8f3d6be63a2da9cf0143f75da20a84a83f4))
* **effect-flowin:** fix CLI entrypoints and move secrets to files (@TheYoxy) ([12b57a4](https://github.com/Endevops/effect/commit/12b57a4ec2edd95f8720ff4e87728619b18237ef))
* **effect-flowin:** harden Flowin auth transport and config (@TheYoxy) ([03ce10a](https://github.com/Endevops/effect/commit/03ce10af23fba67fb3a144f55c4b5126e7944b84)), refs [#10](https://github.com/Endevops/effect/issues/10)
* **effect-flowin:** make inbound Peppol downloads binary-safe (@TheYoxy) ([0cc5cca](https://github.com/Endevops/effect/commit/0cc5cca7ff79a51ba8fe79ff34c347f0cc7a6d90))
* **effect-flowin:** send mutating operations once by default (@TheYoxy) ([401923f](https://github.com/Endevops/effect/commit/401923f29b48d03bf572fdb2936e2065691240cc))
* **effect-flowin:** send mutating operations once by default (@TheYoxy) ([04e729b](https://github.com/Endevops/effect/commit/04e729b5daa100bb82d442534c2a30d7dcb3f8e5)), refs [#5](https://github.com/Endevops/effect/issues/5)

## [2.0.1](https://github.com/Endevops/effect/compare/effect-flowin-v2.0.0...effect-flowin-v2.0.1) (2026-12-15)


### Bug Fixes

* correcting findings from lint (@TheYoxy) ([7b7be7e](https://github.com/Endevops/effect/commit/7b7be7e25d60efdbcc90ab5e90d065ffab52ccba))

## [2.0.0](https://github.com/Endevops/effect/compare/effect-flowin-v1.2.0...effect-flowin-v2.0.0) (2026-12-15)


### ⚠ BREAKING CHANGES

* **credentials:** FlowinTokenRequestRejected and FlowinTokenRequestServerError constructors gain a required body field.
* **credentials:** token error classes and _tags renamed with a Flowin prefix; 5xx token responses now fail with FlowinTokenRequestServerError.
* **credentials:** TokenRequestFailed is removed. Catch the per-kind errors (TokenRequestNetworkError, TokenRequestRejected, TokenResponseUnreadable, TokenResponseInvalid, TokenRequestTimedOut) via the CredentialsError union.

### Features

* **cli:** print failure causes as structured JSON on stderr (@TheYoxy) ([0b2a380](https://github.com/Endevops/effect/commit/0b2a38009d0a179a8985aa22055625c101590ea4))
* **cli:** use pretty console errors outside agent runs (@TheYoxy) ([693c416](https://github.com/Endevops/effect/commit/693c41670d9dc2ebe0d8526362df35a131d366f0))
* **credentials:** include token response body in errors (@TheYoxy) ([ccd7dc2](https://github.com/Endevops/effect/commit/ccd7dc2154a69b012d1c31efed2142864eeefb86))
* **credentials:** prefix token errors and split 5xx (@TheYoxy) ([e716093](https://github.com/Endevops/effect/commit/e7160930e082888294068c309c20a0e76e320f80))
* **credentials:** split token errors by failure kind (@TheYoxy) ([afdbc85](https://github.com/Endevops/effect/commit/afdbc856c472dd5de8a732c4d4ade1bc430704ad))
* **effect-flowin:** add CLI for all GET operations (@TheYoxy) ([12c8a31](https://github.com/Endevops/effect/commit/12c8a31f46439e0b736a71f72f5fe2d22388ef29))
* **effect-flowin:** let CLI flags override credentials (@TheYoxy) ([d7c7d67](https://github.com/Endevops/effect/commit/d7c7d6742a82f1e5d697b47460f7f9f8f25a7fdb))
* **oxlint-config:** cover effect/cli and platform-node in prefer-effect-pipe (@TheYoxy) ([e6bda03](https://github.com/Endevops/effect/commit/e6bda03a52b9cfce83d2fb6fcb93c2907d96fef2))
* **oxlint-config:** enforce Effect namespace imports and module docs (@TheYoxy) ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3268e01a70c20acd15f8cdd32a590786f7))

## [1.2.0](https://github.com/Endevops/effect/compare/effect-flowin-v1.1.0...effect-flowin-v1.2.0) (2026-12-13)

### Features

- **oxlint-config:** add prefer-option and adopt Option across the codebase ([41aaddd](https://github.com/Endevops/effect/commit/41aadddeae3a6aee3cbd681f6272e9ba9353d2e9))
- **oxlint-config:** extract Effect rules and apply them workspace-wide ([0b8bb17](https://github.com/Endevops/effect/commit/0b8bb179241ea046755819a90d4f0cf2dc450e40))

### Bug Fixes

- **effect-flowin:** satisfy the remaining Effect lint rules ([6c93e0b](https://github.com/Endevops/effect/commit/6c93e0b7b00a2837c0975ea37638a2390cf40d49))
