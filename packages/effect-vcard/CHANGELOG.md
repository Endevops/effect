# Changelog

## [2.0.0](https://github.com/Endevops/effect/compare/effect-vcard-v1.0.0...effect-vcard-v2.0.0) (2026-12-16)


### ⚠ BREAKING CHANGES

* **effect-vcard:** effect-vcard encodes PREF per version (4.0 PREF=<n> with no TYPE=pref; 2.1/3.0 TYPE=...,pref with no PREF parameter, ranks above 1 collapsing to TYPE=pref) and rejects pref ranks outside 1-100 in hand-built documents.

### Bug Fixes

* **effect-vcard:** spell PREF by version on encode (@TheYoxy) ([eafef36](https://github.com/Endevops/effect/commit/eafef3680fe06edc053d091b56919d03f59e179c))
* **effect-vcard:** spell PREF by version on encode (@TheYoxy) ([43eb38d](https://github.com/Endevops/effect/commit/43eb38d11572d1b32f207eeb55c338136be5f33e)), refs [#15](https://github.com/Endevops/effect/issues/15)

## 1.0.0 (2026-12-15)


### ⚠ BREAKING CHANGES

* **effect-vcard:** VCard21 encoded documents now require an emails array and VCard30 documents now require a languages array; code constructing encoded cards must supply them (decoding always does).
* **effect-vcard:** VCard21, VCard30 and VCard40 encoded documents now require an extensions array; code constructing encoded cards must supply it (decoding always does).
* decoded values are plain objects, not class instances. Schema.Class members such as make, fields, extend, methods, Equal and Hash are gone; construct decoded values through the schema or build Encoded values where a codec decodes them.
* **effect-vcard:** Contact and ContactFromVCard are gone; use the VCard document schemas and VCardFromString instead.

### Features

* **effect-vcard:** add a vCard contact codec (@TheYoxy) ([79fc7af](https://github.com/Endevops/effect/commit/79fc7af511df61b5134e008824a7201a13efd92e))
* **effect-vcard:** add EMAIL to 2.1 and LANG to 3.0 (@TheYoxy) ([0766e00](https://github.com/Endevops/effect/commit/0766e00ea40ed96b712187625b2dc2fd1e44798e))
* **effect-vcard:** decode multi-card files with partial success (@TheYoxy) ([f222476](https://github.com/Endevops/effect/commit/f2224764e388fc7e1e2bce812d195d7be8786d02))
* **effect-vcard:** decode quoted-printable on 2.1 and 3.0 (@TheYoxy) ([22cab4b](https://github.com/Endevops/effect/commit/22cab4bdd00965c04995b0c6ada878070e4a1529))
* **effect-vcard:** model vCard 2.1, 3.0 and 4.0 documents (@TheYoxy) ([6b61c55](https://github.com/Endevops/effect/commit/6b61c55793cdacd79e021990c6cbeb6005dea74e))
* **effect-vcard:** normalize TYPE=PREF to pref 1 (@TheYoxy) ([cde0cc8](https://github.com/Endevops/effect/commit/cde0cc8342ccd7d8bb4f274bc0f15692940278d2))
* **effect-vcard:** preserve unmodeled properties as extensions (@TheYoxy) ([1eba35c](https://github.com/Endevops/effect/commit/1eba35cd6148dbca9386309c9ec18a623e253a6e))
* **oxlint-config:** enforce Effect namespace imports and module docs (@TheYoxy) ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3268e01a70c20acd15f8cdd32a590786f7))


### Bug Fixes

* resolve all lint errors and warnings (@TheYoxy) ([74d4d0c](https://github.com/Endevops/effect/commit/74d4d0c9b2af1d45316960c8bc2a7a7e43f6bce9))


### Code Refactoring

* replace Schema.Class with Schema.Opaque (@TheYoxy) ([a39aac9](https://github.com/Endevops/effect/commit/a39aac9a45fa57fee52890b055b95448cd5de05c))
