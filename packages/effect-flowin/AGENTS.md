# AGENTS.md

Effect SDK for the Wolters Kluwer Flowin e-invoicing API. Single private TypeScript package, not a monorepo. `pnpm` + Vite+ (`vp`).

`src/services/` is generated from `spec/openapi.json`; everything else in `src/` is hand-written.

## Commands

Node >= 26 (pinned via `mise.toml`). Run `pnpm install` first: `prepare` patches `tsc` with `@effect/tsgo` and generates the Vite+ config, so `pnpm typecheck` is wrong without it.

| Task                                       | Command                                                                                |
| ------------------------------------------ | -------------------------------------------------------------------------------------- |
| Full gate (fmt + lint + typecheck)         | `pnpm check && pnpm typecheck`                                                         |
| Auto-fix format/lint                       | `pnpm check:fix`                                                                       |
| Format / lint only                         | `pnpm fmt` / `pnpm lint`                                                               |
| Typecheck only                             | `pnpm typecheck`                                                                       |
| Tests (run once)                           | `pnpm test`                                                                            |
| Single file / single test                  | `pnpm test src/credentials.spec.ts` / `pnpm test src/credentials.spec.ts -t "pattern"` |
| Coverage                                   | `pnpm test:coverage`                                                                   |
| Build                                      | `pnpm build`                                                                           |
| CLI (built file, needs `pnpm build` first) | `pnpm cli <command>`                                                                   |
| Regenerate the client                      | `pnpm generate`                                                                        |
| Convert the spec only                      | `pnpm convert`                                                                         |
| Refresh spec + regenerate                  | `mise run spec:refresh`                                                                |
| Fallow whole-project scan                  | `pnpm fallow`                                                                          |
| Fallow changed-code gate                   | `pnpm fallow:audit --base master`                                                      |

`pnpm check` runs format + lint only (type-aware lint via `lint.options.typeAware`, but no `tsc`); `pnpm typecheck` is a separate step and must be run explicitly. Run the gate through the npm script, not `vp check` directly: only `effect-tsgo` resolves the patched type-aware linter.

## Toolchain config

All lint, format, test, and pack config lives **only** in the root `vite.config.ts` (`fmt`, `lint`, `test`, `pack`, `staged` blocks). There is no `.eslintrc`, `.prettierrc`, or `vitest.config.*`; do not add nested configs — Oxlint/Oxfmt ignore them in Vite+ mode.

- Vite is aliased to `@voidzero-dev/vite-plus-core` via `pnpm-workspace.yaml`; import `defineConfig` from `vite-plus`, not `vite` (lint rule `vite-plus/prefer-vite-plus-imports`).
- Formatter: 150-char width, single quotes, semicolons, `trailingComma: es5`, no arrow parens, sorted imports. Don't hand-format.
- `vendor/**` and `src/services/**` are excluded from format and lint. `vendor/distilled` is the upstream codegen submodule; `src/services` is generated.
- Tests use `@effect/vitest` (`it.effect`, `layer`) and are colocated as `src/*.spec.ts`.
- Effect HTTP and `@effect/platform-node` APIs still live in Effect's unstable namespace, which the client intentionally uses. `effecttsgo/unstable-api-usage` is off for `src/**/*.ts`; the generation scripts also disable the parent-import and `any` rules because they call vendored code.

## Import rules (enforced as errors)

- Always include the `.ts` extension.
- Cross-directory imports in `src/` must use the `#/*` alias (`#/index.ts`), never relative parent paths (`import/no-relative-parent-imports`).
- Type-only imports must be separate `import type { … }` statements.
- `typescript/no-explicit-any` is an error in `src/`.
- `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` are on; tests use `!`/assertions rather than relaxed tsconfig options.
- The package is ESM (`"type": "module"`); do not introduce CommonJS.

## Architecture

| Path                     | Role                                                                                                                                                                                                                                                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`           | Public surface: re-exports the hand-written modules and every generated operation and type.                                                                                                                                                                                                                      |
| `src/services/flowin.ts` | **Generated** operations, request/response types, per-status error classes. Never edit.                                                                                                                                                                                                                          |
| `src/credentials.ts`     | OAuth2 client-credentials token cache and the mutual-TLS `FlowinHttpClient`; `CredentialsFromEnv` reads the `FLOWIN_*` variables; `credentialsWithOverrides` merges per-value overrides (the CLI flags) over them.                                                                                               |
| `src/protocol.ts`        | Flowin's JSON:API wire details over the distilled REST protocol: bearer token, media type, error envelope, and routing every send through `FlowinHttpClient`.                                                                                                                                                    |
| `src/errors.ts`          | Common HTTP errors re-exported from core, plus `UnknownFlowinError`, `FlowinParseError`, the per-kind token errors, and the service error union.                                                                                                                                                                 |
| `src/retry.ts`           | Per-SDK `Retry` service and the `transient`, `throttling`, `none`, and `policy` helpers.                                                                                                                                                                                                                         |
| `src/traits.ts`          | Re-exports the distilled trait vocabulary the generated module imports.                                                                                                                                                                                                                                          |
| `src/cli.ts`             | `effect/cli` entry point, packed to `dist/cli.js` and exposed as the `effect-flowin` bin. Registers the credential flags as global settings, so `--help` needs no env.                                                                                                                                           |
| `src/commands/`          | One command group per domain (`suppliers`, `peppol`, `zoomit`, `reporting`), every command described with its endpoint. `run.ts` holds the global credential settings, the shared described arguments, and `call` (resolve flags over env, run, print JSON, report failures on stderr). Factories take no layer. |
| `scripts/convert.ts`     | OpenAPI → Smithy conversion, media-type normalization, patches, and explicit telemetry defaults.                                                                                                                                                                                                                 |
| `scripts/generate.ts`    | Smithy → Effect SDK compilation and Flowin's provider `SdkSpec`.                                                                                                                                                                                                                                                 |
| `spec/openapi.json`      | Upstream Flowin OpenAPI document.                                                                                                                                                                                                                                                                                |
| `patches/`               | JSON patches that model raw XML bodies, raw document responses, and the optional integrator header.                                                                                                                                                                                                              |

Domain gotchas:

- Flowin requires mutual TLS on every request, including the token request. `FlowinHttpClient` exists so an ambient `HttpClient.HttpClient` is never used; keep it that way when adding transport code.
- The generated operations take a JSON:API `data` member. Outbound Peppol document operations take a pre-serialized XML string and must send it verbatim as `application/xml` (the `bodyMediaType` patch and the protocol's media-type filter).
- `Credentials` resolves a token effect per request; the token cache is per layer value, so token reuse depends on providing the same layer.
- Telemetry values are set explicitly in `scripts/convert.ts`. The converter's defaults derive them from the package name, which would produce awkward span names.

## Generation

Do not hand-edit `src/services/*`. Fix the Smithy model with a patch in `patches/` and rerun `pnpm generate`.

- The converter and compiler live in the `vendor/distilled` git submodule: `.generated-specs/` is gitignored.
- `git submodule update --init` is required before `pnpm generate`; keep the submodule pinned to the commit the generated output was produced against.
- The OpenAPI converter only understands `application/json`, so `scripts/convert.ts` rekeys `application/vnd.api+json` before conversion and the XML patches restore the real media type.
- Regeneration formats `src/services` with Oxfmt defaults, then the file is excluded from the repo formatter. Do not commit unrelated whitespace changes to the generated module.

## Tests

- `src/credentials.spec.ts` drives a scripted `HttpClient`: it asserts the token cache, the bearer header, JSON:API media types, verbatim XML bodies, typed errors, and that an ambient `HttpClient` is never used.
- Tests provide `TestHttp`, `TestFlowinClient`, and `TestCredentials` rather than the production mutual-TLS layer.
- `src/cli.spec.ts` runs the real command tree with no injected layer (commands take none): help paths, the missing-config error, flag-over-env precedence against a closed local port, and `resolveCredentialsConfig` merging. Network-touching cases use `it.live`; under `it.effect` the TestClock blocks the token cache timeout. The `cli` script runs `dist/cli.js`, not `src/cli.ts`: Node cannot strip types from the vendored TS the bun-condition export resolves to.
- `test.isolate` is off in `vite.config.ts`; don't rely on module-level mutable state across tests.
- New protocol behaviour (media types, error envelopes, token caching) needs a spec in `credentials.spec.ts` or a new `src/*.spec.ts`.

## Quality gates

The pre-commit hook runs `vp staged`, which includes `effect-tsgo vp check --fix` and a `fallow --changed-since HEAD --type-aware --fail-on-issues` pass. If a change trips fallow, fix the issue rather than raising thresholds or adding an override.

`.fallowrc.jsonc` keeps its exclusions narrow and reasoned: `vendor/**` is the upstream submodule, generated output and tooling are outside the health budget, and `src/protocol.ts` has one explicit CRAP override because static CRAP has no coverage input in the hook. Do not widen these without a matching note.

## Commits

After finishing a task, commit the work using the [Angular commit convention](https://github.com/angular/angular/blob/main/contributing-docs/commit-message-guidelines.md): `type(scope): subject`, imperative, lowercase subject, no trailing period, one logical change per commit.

- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- Scope is optional but useful here, e.g. `fix(credentials): refresh the token before expiry`.
- Breaking changes get `BREAKING CHANGE:` in the footer (or `type!:`).
- Never commit `dist/`, `coverage/`, `.generated-specs/`, or generated `.vite-hooks/_` output.

---

<!-- fallow:setup-hooks:start -->

## Fallow checks

Use fallow for code-quality, cleanup, and setup tasks in this repository. Fallow checks the changed code before each `git commit` and `git push`. In Claude Code and Codex, a PreToolUse hook from `fallow agent install` runs this check and blocks the command when the verdict is `fail`. Other agents run the check themselves: `fallow audit --format json --quiet --explain --gate-marker agent`. If the verdict is `fail`, fix the reported findings before you try again. A JSON runtime error such as `{ "error": true, ... }` does not block.

Audit defaults to `gate=new-only`: only findings introduced by the current changeset affect the verdict. Inherited findings on touched files are reported under `attribution` and annotated with `introduced: false`, but do not block the commit. Set `[audit] gate = "all"` in `fallow.toml` to gate every finding in changed files.

For non-skill agents, treat the task map below as the local onboarding source: run the listed fallow command before destructive edits, before commits, and before pull request handoff.

## Fallow task map

| When the agent is about to...                                        | Run                                                                                                                                                             |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| delete an "unused" export or file                                    | `fallow dead-code --trace <file>:<export>`                                                                                                                      |
| prove a TypeScript symbol's exact consumers before refactoring       | `fallow dead-code --type-aware --symbol-impact <file>:<export-or-class.method>`                                                                                 |
| find how one module reaches another                                  | `fallow trace --path <from> <to>` (Reports `reachable: false` instead of failing when no import path exists; type-only hops are reported, not skipped.)         |
| delete an "unused" dependency                                        | `fallow dead-code --trace-dependency <name>`                                                                                                                    |
| migrate a dependency                                                 | `fallow trace --dependency <name> --sites` (Counts each imported name, follows one hop through project wrappers, and counts each use that it cannot resolve.)   |
| commit or open a PR                                                  | `fallow audit --base <ref>`                                                                                                                                     |
| read a diff before approving it                                      | `fallow review --base <ref> --brief` (orientation, never gates: deterministic and always exit 0, unlike the audit row)                                          |
| prioritize refactoring                                               | `fallow health --hotspots --targets`                                                                                                                            |
| ask who owns code                                                    | `fallow health --ownership`                                                                                                                                     |
| check untested-but-reachable code                                    | `fallow health --coverage-gaps`                                                                                                                                 |
| improve or check the tests of a change                               | `fallow mutation --plan --base <ref>` (The plan runs no code. Without `--plan`, the command runs the project tests against each mutant, so ask the user first.) |
| consolidate duplication                                              | `fallow dupes --trace dup:<fingerprint>`                                                                                                                        |
| find feature flags                                                   | `fallow flags`                                                                                                                                                  |
| check which architecture rules apply to a file before changing it    | `fallow guard <files>`                                                                                                                                          |
| check import cycles, boundaries and policy rules after changing code | `fallow architecture`                                                                                                                                           |
| surface security candidates                                          | `fallow security`                                                                                                                                               |
| understand a finding                                                 | `fallow explain <issue-type>`                                                                                                                                   |
| scope a monorepo                                                     | `--workspace <glob> / --changed-workspaces <ref>` (global flags, prefix any command)                                                                            |

<!-- fallow:setup-hooks:end -->
