## 0.4.2 (2026-12-30)

### 🔥 Performance

- **effect-coda:** annotate pure constructors for tree-shaking ([17f6738](https://github.com/Endevops/effect/commit/17f6738))

### ❤️ Thank You

- Floryan Simar

## 0.4.1 (2026-12-24)

This was a version bump only for effect-coda to align it with other projects, there were no code changes.

## 0.4.0 (2026-12-24)

### 🚀 Features

- **oxlint-config:** enforce Effect namespace imports and module docs ([5b851f3](https://github.com/Endevops/effect/commit/5b851f3))
- **oxlint-config:** add prefer-option and adopt Option across the codebase ([41aaddd](https://github.com/Endevops/effect/commit/41aaddd))
- **oxlint-config:** extract Effect rules and apply them workspace-wide ([0b8bb17](https://github.com/Endevops/effect/commit/0b8bb17))

### 🩹 Fixes

- ⚠️  **effect-coda:** enforce balance and continuity checks ([bd62a3b](https://github.com/Endevops/effect/commit/bd62a3b))
- ⚠️  **effect-coda:** reject out-of-order and duplicate continuations ([185c4e9](https://github.com/Endevops/effect/commit/185c4e9))
- resolve all lint errors and warnings ([74d4d0c](https://github.com/Endevops/effect/commit/74d4d0c))
- formatted changelog ([1473af5](https://github.com/Endevops/effect/commit/1473af5))
- **effect-coda:** make constructors and add pipeable overloads ([9141ea9](https://github.com/Endevops/effect/commit/9141ea9))

### ⚠️  Breaking Changes

- **effect-coda:** enforce balance and continuity checks  ([bd62a3b](https://github.com/Endevops/effect/commit/bd62a3b))
  statements that previously decoded with a wrong new
  balance, mismatched statement or account numbers, out-of-order movements
  or truncated structured communications now fail decoding, as do
  structure 1-3 account numbers containing spaces or punctuation.
- **effect-coda:** reject out-of-order and duplicate continuations  ([185c4e9](https://github.com/Endevops/effect/commit/185c4e9))
  malformed CODA files with out-of-order, duplicated or
  mismatched continuation records that previously decoded with scrambled text
  now fail decoding. Valid files decode byte-identical values.
  Refs #9

### ❤️ Thank You

- Floryan Simar