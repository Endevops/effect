# Changelog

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
