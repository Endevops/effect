## 0.1.2 (2026-12-30)

### 🔥 Performance

- **effect-vcard:** annotate pure constructors for tree-shaking ([e072b8e](https://github.com/Endevops/effect/commit/e072b8e))

### ❤️ Thank You

- Floryan Simar

## 0.1.1 (2026-12-24)

This was a version bump only for effect-vcard to align it with other projects, there were no code changes.

## 0.1.0 (2026-12-24)

### 🚀 Features

- **oxlint-config:** enforce Effect namespace imports and module docs ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3))
- **effect-vcard:** decode multi-card files with partial success ([f222476](https://github.com/Endevops/effect/commit/f222476))
- **effect-vcard:** normalize TYPE=PREF to pref 1 ([cde0cc8](https://github.com/Endevops/effect/commit/cde0cc8))
- ⚠️  **effect-vcard:** add EMAIL to 2.1 and LANG to 3.0 ([0766e00](https://github.com/Endevops/effect/commit/0766e00))
- **effect-vcard:** decode quoted-printable on 2.1 and 3.0 ([22cab4b](https://github.com/Endevops/effect/commit/22cab4b))
- ⚠️  **effect-vcard:** preserve unmodeled properties as extensions ([1eba35c](https://github.com/Endevops/effect/commit/1eba35c))
- ⚠️  **effect-vcard:** model vCard 2.1, 3.0 and 4.0 documents ([6b61c55](https://github.com/Endevops/effect/commit/6b61c55))
- **effect-vcard:** add a vCard contact codec ([79fc7af](https://github.com/Endevops/effect/commit/79fc7af))

### 🩹 Fixes

- ⚠️  **effect-vcard:** spell PREF by version on encode ([43eb38d](https://github.com/Endevops/effect/commit/43eb38d))
- resolve all lint errors and warnings ([74d4d0c](https://github.com/Endevops/effect/commit/74d4d0c))

### ⚠️  Breaking Changes

- **effect-vcard:** spell PREF by version on encode  ([43eb38d](https://github.com/Endevops/effect/commit/43eb38d))
  effect-vcard encodes PREF per version (4.0 PREF=<n>
  with no TYPE=pref; 2.1/3.0 TYPE=...,pref with no PREF parameter, ranks
  above 1 collapsing to TYPE=pref) and rejects pref ranks outside 1-100
  in hand-built documents.
  Refs #15
- **effect-vcard:** add EMAIL to 2.1 and LANG to 3.0  ([0766e00](https://github.com/Endevops/effect/commit/0766e00))
  VCard21 encoded documents now require an emails array and VCard30 documents now require a languages array; code constructing encoded cards must supply them (decoding always does).
- **effect-vcard:** preserve unmodeled properties as extensions  ([1eba35c](https://github.com/Endevops/effect/commit/1eba35c))
  VCard21, VCard30 and VCard40 encoded documents now require an extensions array; code constructing encoded cards must supply it (decoding always does).
- **effect-vcard:** model vCard 2.1, 3.0 and 4.0 documents  ([6b61c55](https://github.com/Endevops/effect/commit/6b61c55))
  Contact and ContactFromVCard are gone; use the VCard
  document schemas and VCardFromString instead.

### ❤️ Thank You

- Floryan Simar

## 0.2.0 (2026-12-24)

### 🚀 Features

- **oxlint-config:** enforce Effect namespace imports and module docs ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3))
- **effect-vcard:** decode multi-card files with partial success ([f222476](https://github.com/Endevops/effect/commit/f222476))
- **effect-vcard:** normalize TYPE=PREF to pref 1 ([cde0cc8](https://github.com/Endevops/effect/commit/cde0cc8))
- ⚠️  **effect-vcard:** add EMAIL to 2.1 and LANG to 3.0 ([0766e00](https://github.com/Endevops/effect/commit/0766e00))
- **effect-vcard:** decode quoted-printable on 2.1 and 3.0 ([22cab4b](https://github.com/Endevops/effect/commit/22cab4b))
- ⚠️  **effect-vcard:** preserve unmodeled properties as extensions ([1eba35c](https://github.com/Endevops/effect/commit/1eba35c))
- ⚠️  **effect-vcard:** model vCard 2.1, 3.0 and 4.0 documents ([6b61c55](https://github.com/Endevops/effect/commit/6b61c55))

### 🩹 Fixes

- ⚠️  **effect-vcard:** spell PREF by version on encode ([43eb38d](https://github.com/Endevops/effect/commit/43eb38d))
- resolve all lint errors and warnings ([74d4d0c](https://github.com/Endevops/effect/commit/74d4d0c))

### ⚠️  Breaking Changes

- **effect-vcard:** spell PREF by version on encode  ([43eb38d](https://github.com/Endevops/effect/commit/43eb38d))
  effect-vcard encodes PREF per version (4.0 PREF=<n>
  with no TYPE=pref; 2.1/3.0 TYPE=...,pref with no PREF parameter, ranks
  above 1 collapsing to TYPE=pref) and rejects pref ranks outside 1-100
  in hand-built documents.
  Refs #15
- **effect-vcard:** add EMAIL to 2.1 and LANG to 3.0  ([0766e00](https://github.com/Endevops/effect/commit/0766e00))
  VCard21 encoded documents now require an emails array and VCard30 documents now require a languages array; code constructing encoded cards must supply them (decoding always does).
- **effect-vcard:** preserve unmodeled properties as extensions  ([1eba35c](https://github.com/Endevops/effect/commit/1eba35c))
  VCard21, VCard30 and VCard40 encoded documents now require an extensions array; code constructing encoded cards must supply it (decoding always does).
- **effect-vcard:** model vCard 2.1, 3.0 and 4.0 documents  ([6b61c55](https://github.com/Endevops/effect/commit/6b61c55))
  Contact and ContactFromVCard are gone; use the VCard
  document schemas and VCardFromString instead.

### ❤️ Thank You

- Floryan Simar