# Changelog

## [0.3.0](https://github.com/Endevops/effect/compare/effect-iban-v0.2.0...effect-iban-v0.3.0) (2026-12-16)


### ⚠ BREAKING CHANGES

* **effect-iban:** effect-iban identifier extraction returns different segments (account ranges were IBAN coordinates with exclusive ends), ibanRegistry flags now match the 89-country SWIFT list, wrong-CIN (IT/SM) and wrong-RIB (French territories) IBANs are now rejected, and the registry build command emits the TypeScript table instead of JSON.
* **effect-iban:** data-last/curried overloads are removed from isValidIBAN, validateIBAN, isValidBBAN, composeIBAN, friendlyFormatIBAN, extractIBAN, parseIBAN, withCountry, withBBANValidation, withoutBBANValidation and sliceIdentifierRange; call them data-first. isValidIBAN/validateIBAN now normalize input instead of rejecting spaced, dashed, dotted or lowercase forms. isValidBBAN now accepts spaced, dashed, dotted and lowercase BBANs and country codes that it previously rejected. composeIBAN normalizes the country code, so a lowercase country code composes instead of returning Option.none(). parseIBAN, extractIBAN and the formats strip dots and all whitespace (tabs, newlines), not only spaces and dashes. All Checksums check*BBAN functions now strip separators and uppercase uniformly; previously only some stripped whitespace/dots and the French check rejected lowercase letters. BICString's decoded type widens from NonEmptyString to plain string (values still decode uppercase at runtime). The CLI `bic parse` command is removed (use `bic extract`) and invalid CLI invocations exit non-zero instead of 0. The default registry and registries returned by the extension helpers are frozen.

### Features

* **effect-iban:** unify normalization and drop data-last APIs (@TheYoxy) ([ac94252](https://github.com/Endevops/effect/commit/ac9425206749245a109beff5b91620e224e5689a)), refs [#19](https://github.com/Endevops/effect/issues/19)


### Bug Fixes

* **effect-iban:** regenerate country table from SWIFT text (@TheYoxy) ([34a3e85](https://github.com/Endevops/effect/commit/34a3e8501fa87a8721f79ead3b63edafdc662929)), refs [#12](https://github.com/Endevops/effect/issues/12)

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
