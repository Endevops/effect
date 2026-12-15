# Changelog

## [0.2.0](https://github.com/Endevops/effect/compare/effect-iban-v0.1.1...effect-iban-v0.2.0) (2026-12-15)


### ⚠ BREAKING CHANGES

* decoded values are plain objects, not class instances. Schema.Class members such as make, fields, extend, methods, Equal and Hash are gone; construct decoded values through the schema or build Encoded values where a codec decodes them.

### Features

* **oxlint-config:** cover effect/cli and platform-node in prefer-effect-pipe (@TheYoxy) ([e6bda03](https://github.com/Endevops/effect/commit/e6bda03a52b9cfce83d2fb6fcb93c2907d96fef2))
* **oxlint-config:** enforce Effect namespace imports and module docs (@TheYoxy) ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3268e01a70c20acd15f8cdd32a590786f7))
* using node runtime for effect-iban cli (@TheYoxy) ([68590e1](https://github.com/Endevops/effect/commit/68590e12502c915ce38cb39f907a93a2e8c75be0))


### Bug Fixes

* resolve all lint errors and warnings (@TheYoxy) ([74d4d0c](https://github.com/Endevops/effect/commit/74d4d0c9b2af1d45316960c8bc2a7a7e43f6bce9))


### Code Refactoring

* replace Schema.Class with Schema.Opaque (@TheYoxy) ([a39aac9](https://github.com/Endevops/effect/commit/a39aac9a45fa57fee52890b055b95448cd5de05c))

## [0.1.1](https://github.com/Endevops/effect/compare/effect-iban-v0.1.0...effect-iban-v0.1.1) (2026-12-13)

### Bug Fixes

- **effect-iban:** add pipeable overloads and hoist CLI yields ([bfb7c9d](https://github.com/Endevops/effect/commit/bfb7c9d0ac5ce9403cd549b26db0a6146ae7600c))
- **effect-iban:** encode CLI output and use effect Array/String ([8459b61](https://github.com/Endevops/effect/commit/8459b61d0f097c3c1ece448cdd4b8ba9a5fb06ee))
