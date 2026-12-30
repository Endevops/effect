## 0.3.4 (2026-12-30)

### 🔥 Performance

- **effect-iban:** annotate pure constructors for tree-shaking ([df5c4e0](https://github.com/Endevops/effect/commit/df5c4e0))

### ❤️ Thank You

- Floryan Simar

## 0.3.3 (2026-12-25)

### 🔥 Performance

- **effect-iban:** annotate pure schema factories for tree-shaking ([00d0d8c](https://github.com/Endevops/effect/commit/00d0d8c))

### ❤️ Thank You

- trial

## 0.3.2 (2026-12-24)

This was a version bump only for effect-iban to align it with other projects, there were no code changes.

## 0.3.1 (2026-12-24)

### 🩹 Fixes

- **effect-iban:** treat empty digits as non-numeric in the oracle model ([0e8ab7c](https://github.com/Endevops/effect/commit/0e8ab7c))

### ❤️ Thank You

- Floryan Simar

## 0.3.0 (2026-12-24)

### 🚀 Features

- ⚠️  **effect-iban:** unify normalization and drop data-last APIs ([ac94252](https://github.com/Endevops/effect/commit/ac94252))
- **oxlint-config:** enforce Effect namespace imports and module docs ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3))
- **oxlint-config:** cover effect/cli and platform-node in prefer-effect-pipe ([e6bda03](https://github.com/Endevops/effect/commit/e6bda03))
- using node runtime for effect-iban cli ([68590e1](https://github.com/Endevops/effect/commit/68590e1))

### 🩹 Fixes

- **effect-iban:** treat empty digits as non-numeric in the oracle model ([0e8ab7c](https://github.com/Endevops/effect/commit/0e8ab7c))
- ⚠️  **effect-iban:** regenerate country table from SWIFT text ([34a3e85](https://github.com/Endevops/effect/commit/34a3e85))
- resolve all lint errors and warnings ([74d4d0c](https://github.com/Endevops/effect/commit/74d4d0c))
- formatted changelog ([1473af5](https://github.com/Endevops/effect/commit/1473af5))
- **effect-iban:** add pipeable overloads and hoist CLI yields ([bfb7c9d](https://github.com/Endevops/effect/commit/bfb7c9d))
- **effect-iban:** encode CLI output and use effect Array/String ([8459b61](https://github.com/Endevops/effect/commit/8459b61))

### ⚠️  Breaking Changes

- **effect-iban:** regenerate country table from SWIFT text  ([34a3e85](https://github.com/Endevops/effect/commit/34a3e85))
  effect-iban identifier extraction returns different
  segments (account ranges were IBAN coordinates with exclusive ends),
  ibanRegistry flags now match the 89-country SWIFT list, wrong-CIN
  (IT/SM) and wrong-RIB (French territories) IBANs are now rejected,
  and the registry build command emits the TypeScript table instead of JSON.
  Refs #12
- **effect-iban:** unify normalization and drop data-last APIs  ([ac94252](https://github.com/Endevops/effect/commit/ac94252))
  data-last/curried overloads are removed from
  isValidIBAN, validateIBAN, isValidBBAN, composeIBAN, friendlyFormatIBAN,
  extractIBAN, parseIBAN, withCountry, withBBANValidation,
  withoutBBANValidation and sliceIdentifierRange; call them data-first.
  isValidIBAN/validateIBAN now normalize input instead of rejecting spaced,
  dashed, dotted or lowercase forms. isValidBBAN now accepts spaced,
  dashed, dotted and lowercase BBANs and country codes that it previously
  rejected. composeIBAN normalizes the country code, so a lowercase country
  code composes instead of returning Option.none(). parseIBAN, extractIBAN
  and the formats strip dots and all whitespace (tabs, newlines), not only
  spaces and dashes. All Checksums check*BBAN functions now strip
  separators and uppercase uniformly; previously only some stripped
  whitespace/dots and the French check rejected lowercase letters.
  BICString's decoded type widens from NonEmptyString to plain string
  (values still decode uppercase at runtime). The CLI `bic parse` command
  is removed (use `bic extract`) and invalid CLI invocations exit non-zero
  instead of 0. The default registry and registries returned by the
  extension helpers are frozen.
  Refs #19

### ❤️ Thank You

- Floryan Simar