# Changelog

## [0.3.0](https://github.com/Endevops/effect/compare/effect-coda-v0.2.0...effect-coda-v0.3.0) (2026-12-15)


### ⚠ BREAKING CHANGES

* decoded values are plain objects, not class instances. Schema.Class members such as make, fields, extend, methods, Equal and Hash are gone; construct decoded values through the schema or build Encoded values where a codec decodes them.

### Features

* **oxlint-config:** enforce Effect namespace imports and module docs (@TheYoxy) ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3268e01a70c20acd15f8cdd32a590786f7))


### Bug Fixes

* resolve all lint errors and warnings (@TheYoxy) ([74d4d0c](https://github.com/Endevops/effect/commit/74d4d0c9b2af1d45316960c8bc2a7a7e43f6bce9))


### Code Refactoring

* replace Schema.Class with Schema.Opaque (@TheYoxy) ([a39aac9](https://github.com/Endevops/effect/commit/a39aac9a45fa57fee52890b055b95448cd5de05c))

## [0.2.0](https://github.com/Endevops/effect/compare/effect-coda-v0.1.0...effect-coda-v0.2.0) (2026-12-13)

### Features

- **oxlint-config:** add prefer-option and adopt Option across the codebase ([41aaddd](https://github.com/Endevops/effect/commit/41aadddeae3a6aee3cbd681f6272e9ba9353d2e9))
- **oxlint-config:** extract Effect rules and apply them workspace-wide ([0b8bb17](https://github.com/Endevops/effect/commit/0b8bb179241ea046755819a90d4f0cf2dc450e40))

### Bug Fixes

- **effect-coda:** make constructors and add pipeable overloads ([9141ea9](https://github.com/Endevops/effect/commit/9141ea96a3706a1a1a824bcdfa9ba7eabaa70b54))
