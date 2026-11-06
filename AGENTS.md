# AGENTS.md

Effect-based parser for CODA files (Belgian bank statements). Single private TypeScript package, not a monorepo. `pnpm` + Vite+ (`vp`).

## Commands

Node >= 26 (pinned via `mise.toml`). Run `pnpm install` first: `prepare` patches `tsc` with `@effect/tsgo` and generates the Vite+ config, so `pnpm typecheck` is wrong without it.

| Task                               | Command                                                                      |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| Full gate (fmt + lint + typecheck) | `pnpm check && pnpm typecheck`                                               |
| Auto-fix format/lint               | `pnpm exec vp check --fix`                                                   |
| Format / lint only                 | `pnpm fmt` / `pnpm lint`                                                     |
| Typecheck only                     | `pnpm typecheck`                                                             |
| Tests (run once)                   | `pnpm test`                                                                  |
| Single file / single test          | `pnpm test src/parser.test.ts` / `pnpm test src/parser.test.ts -t "pattern"` |
| Coverage                           | `pnpm test:coverage`                                                         |
| Build                              | `pnpm build`                                                                 |

`vp check` runs format + lint only (type-aware lint via `lint.options.typeAware`, but no `tsc`); `pnpm typecheck` is a separate step and must be run explicitly. No `.github` workflows exist; the gate is local plus the pre-commit hook.

## Toolchain config

All lint, format, test, and pack config lives **only** in the root `vite.config.ts` (`fmt`, `lint`, `test`, `pack`, `staged` blocks). There is no `.eslintrc`, `.prettierrc`, or `vitest.config.*`; do not add nested configs — Oxlint/Oxfmt ignore them in Vite+ mode.

- Vite is aliased to `@voidzero-dev/vite-plus-core` via `pnpm-workspace.yaml`; import `defineConfig` from `vite-plus`, not `vite` (lint rule `vite-plus/prefer-vite-plus-imports`).
- Formatter: 150-char width, single quotes, semicolons, `trailingComma: es5`, no arrow parens, sorted imports. Don't hand-format.
- Tests use `@effect/vitest` (`it.effect`) and are colocated as `src/*.test.ts`.

## Import rules (enforced as errors)

- Always include the `.ts` extension.
- Cross-directory imports must use the `#/*` alias (`#/index.ts`), never relative parent paths (`import/no-relative-parent-imports`).
- Type-only imports must be separate `import type { … }` statements.
- `typescript/no-explicit-any` is an error. `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` are on; tests use `!`/assertions rather than relaxed tsconfig options. Don't loosen the tsconfig to make malformed-input handling compile.

## Architecture

| File                 | Role                                                                                                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/parser.ts`      | Ordered record state machine over fixed 128-character records; record types `0,1,2,3,4,8,9`. Contains `decodeCodaResult` (internal, collects every `SchemaIssue`).                             |
| `src/structured.ts`  | Annex III structured-communication decoder: one Match table over format codes (100–127, non-contiguous), field offsets inline. Unknown codes decode to `unknownStructured` instead of failing. |
| `src/fields.ts`      | Shared scalar `Schema` codecs for fixed-width fields (digits, amounts, signs, dates, times, currencies, account structures).                                                                   |
| `src/pretty.ts`      | Internal YAML-like renderer behind every model class's `toString()`; omits null and empty fields.                                                                                              |
| `src/schema.ts`      | Effect `Schema` models for documents and decoded payloads. This is the public model surface.                                                                                                   |
| `src/from-string.ts` | `CodaDocumentsFromString(options?)`, decode-only Schema factory (encoding back to text is intentionally forbidden).                                                                            |
| `src/index.ts`       | Public surface: the model schemas plus the `CodaDocumentsFromString` codec factory. Everything else is internal.                                                                               |

Domain gotchas:

- CODA dates are `DDMMYY` with no century; `yearBase` (default `2000`) is an application choice, not part of the standard. It is threaded into `structured.ts` too.
- Amounts are parsed as integer thousandths (`milli`) for exact debit/credit totals; trailer totals are verified against the detail-0000 movement sums, and the trailer record count against the number of countable records.
- Any new record-type behavior must keep the ordered state machine: errors are reported as `SchemaIssue` values, not thrown, per record.
- Public failures are standard `SchemaError` values. Do not reintroduce tagged error classes or public parse functions; the public API is only the model schemas and `CodaDocumentsFromString`.

## Tests and fixtures

- Fixtures in `src/fixtures/*.coda` are real fixed-width files: **every line must be exactly 128 characters**. Build modified lines with the existing `pad`/`replaceAt` helpers in `parser.test.ts` instead of retyping them.
- Assert issue messages through `decodeCodaResult` (internal) or `Schema.decodeEffect(CodaDocumentsFromString())(input, { errors: 'all' })`. Format `SchemaIssue` values with `SchemaIssue.makeFormatterDefault()`.
- `test.isolate` is off in `vite.config.ts`; don't rely on module-level mutable state across tests.

## Quality gates you should not "fix" by splitting

`src/parser.ts` and `src/structured.ts` have deliberate cognitive-complexity/unit-size overrides in `.fallowrc.jsonc` (single record-ordering state machine; single format-table switch). The pre-commit hook runs `vp staged`, which includes `vp check --fix` and a `fallow --changed-since HEAD --type-aware --fail-on-issues` pass. If a change trips fallow, prefer fixing the issue over raising thresholds.

## Commits

After finishing a task, commit the work using the [Angular commit convention](https://github.com/angular/angular/blob/main/contributing-docs/commit-message-guidelines.md): `type(scope): subject`, imperative, lowercase subject, no trailing period, one logical change per commit.

- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- Scope is optional but useful here, e.g. `fix(parser): reject 127-character records`.
- Breaking changes get `BREAKING CHANGE:` in the footer (or `type!:`).
- Never commit `dist/`, `coverage/`, or generated `.vite-hooks/_` output.
