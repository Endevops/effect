# AGENTS.md

Effect-native IBAN, BBAN and BIC library for TypeScript. Single private package, not a monorepo. `pnpm` + Vite+ (`vp`).

## Commands

Node >= 26 (pinned via `mise.toml`). Run `pnpm install` first: `prepare` patches `tsc` with `@effect/tsgo` and generates the Vite+ config, so `pnpm typecheck` is wrong without it.

| Task                               | Command                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------ |
| Full gate (fmt + lint + typecheck) | `pnpm check && pnpm typecheck`                                           |
| Auto-fix format/lint               | `pnpm check:fix`                                                         |
| Format / lint only                 | `pnpm fmt` / `pnpm lint`                                                 |
| Typecheck only                     | `pnpm typecheck`                                                         |
| Tests (run once)                   | `pnpm test`                                                              |
| Single file / single test          | `pnpm test src/iban.spec.ts` / `pnpm test src/iban.spec.ts -t "pattern"` |
| Coverage                           | `pnpm test:coverage`                                                     |
| Build                              | `pnpm build`                                                             |
| CLI                                | `pnpm cli <registry\|iban\|bic> ...`                                     |
| Regenerate the registry JSON       | `mise run registry:build`                                                |
| Fallow whole-project scan          | `pnpm fallow`                                                            |
| Fallow changed-code gate           | `pnpm fallow:audit --base master`                                        |

`pnpm check` runs format + lint only (type-aware lint via `lint.options.typeAware`, but no `tsc`); `pnpm typecheck` is a separate step and must be run explicitly. Run the gate through the npm script, not `vp check` directly: only `effect-tsgo` resolves the patched type-aware linter.

## Toolchain config

All lint, format, test, and pack config lives **only** in the root `vite.config.ts` (`fmt`, `lint`, `test`, `pack`, `staged` blocks). There is no `.eslintrc`, `.prettierrc`, or `vitest.config.*`; do not add nested configs — Oxlint/Oxfmt ignore them in Vite+ mode.

- Vite is aliased to `@voidzero-dev/vite-plus-core` via `pnpm-workspace.yaml`; import `defineConfig` from `vite-plus`, not `vite` (lint rule `vite-plus/prefer-vite-plus-imports`).
- Formatter: 150-char width, single quotes, semicolons, `trailingComma: es5`, no arrow parens, sorted imports. Don't hand-format.
- Tests use `@effect/vitest` (`it.effect`) and are colocated as `src/*.spec.ts`.
- `effect/cli` is part of Effect v4 (`effect/cli/Command`), not a separate package.

## Import rules (enforced as errors)

- Always include the `.ts` extension.
- Cross-directory imports in `src/` must use the `#/*` alias (`#/index.ts`), never relative parent paths (`import/no-relative-parent-imports`).
- Type-only imports must be separate `import type { … }` statements.
- `typescript/no-explicit-any` is an error in `src/`.
- `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` are on; tests use `!`/assertions rather than relaxed tsconfig options.
- The package is ESM (`"type": "module"`); do not introduce CommonJS.

## Architecture

| Path                       | Role                                                                                                                              |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`             | Public surface.                                                                                                                   |
| `src/country.ts`           | `Schema` models for country specifications, the registry type, and the public country view.                                       |
| `src/data/countrySpecs.ts` | The country table. Data only.                                                                                                     |
| `src/registry.ts`          | `defaultCountryRegistry`, immutable extension helpers, and identifier-range slicing.                                              |
| `src/checksums.ts`         | MOD-97-10 and the national BBAN check digits (Norway, Belgium, Spain, France, ...).                                               |
| `src/errors.ts`            | Validation error literals, validation result classes, and `Schema.TaggedError` failures.                                          |
| `src/iban.ts`              | `isValidIBAN`, `validateIBAN`, `isValidBBAN`, `isSEPACountry`, `isQRIBAN`, `composeIBAN`, `extractIBAN`, formatting, `parseIBAN`. |
| `src/bic.ts`               | BIC validation, extraction and parsing.                                                                                           |
| `src/cli.ts`               | `effect/cli` entry point.                                                                                                         |
| `src/commands/`            | `registry build` (parses the SWIFT registry text) and the `iban`/`bic` utility commands.                                          |
| `registry/registry.txt`    | The SWIFT IBAN registry text file (ISO-8859-1), input of `registry build`.                                                        |

Domain gotchas:

- `isValidIBAN` does **not** normalize input: spaces and dashes make it invalid. `extractIBAN` and `electronicFormatIBAN` do normalize. Keep that split.
- The registry is immutable. Extend it with `withCountry` / `withBBANValidation` and pass it through `{ registry }`; never reintroduce a mutable global.
- `CountrySpec` is optional-field data; the BBAN validator is separate because functions cannot live in a `Schema`.

## Tests

- `src/iban.spec.ts` covers all registry samples, error codes, extraction and formatting, plus the registry extension tests.
- `src/bic.spec.ts` covers BIC validation, extraction and parsing.
- `test.isolate` is off in `vite.config.ts`; don't rely on module-level mutable state across tests.

## Quality gates

The pre-commit hook runs `vp staged`, which includes `effect-tsgo vp check --fix` and a `fallow --changed-since HEAD --type-aware --fail-on-issues` pass. If a change trips fallow, fix the issue rather than raising thresholds or adding an override.

## Commits

After finishing a task, commit the work using the [Angular commit convention](https://github.com/angular/angular/blob/main/contributing-docs/commit-message-guidelines.md): `type(scope): subject`, imperative, lowercase subject, no trailing period, one logical change per commit.

- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- Scope is optional but useful here, e.g. `fix(iban): reject spaces in isValidIBAN`.
- Breaking changes get `BREAKING CHANGE:` in the footer (or `type!:`).
- Never commit `dist/`, `coverage/`, `.generated-specs/`, or generated `.vite-hooks/_` output.
