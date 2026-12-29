<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Imports

Import `defineConfig` from `vite-plus` in `vite.config.ts`. Import test APIs (`describe`, `it`/`test`, `expect`, `vi`, hooks) from `vite-plus/test`, not from `vitest` or `@jest/globals`. A single `vite-plus` install provides them; `vp test` resolves its bundled Vitest 5 even if `vitest` is not in `package.json`, so run `tsc` and `vp lint` to catch leftover `vitest` imports that npm hoisting masks.

- Keep test configuration in the `test` block of `vite.config.ts` and remove `vitest.config.*` — Vitest loads `vitest.config.*` before `vite.config.ts` and ignores `test` settings in `vite.config.ts` while it exists.
- Custom matchers (`expect.extend`): declare methods directly on `interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown>` inside `declare module 'vite-plus/test'` with `import 'vite-plus/test'`. Keeping `declare module 'vitest'` requires a direct `vitest` dependency pinned to Vite+'s exact bundled version. Return `R` for synchronous matchers and `Promise<void>` for asynchronous matchers. Avoid legacy `Assertion<T>` declarations that return the received type, `unknown` or `any`. Keep generic defaults identical or `tsc` reports `TS2428`.
- Register jest-dom matchers with `import '@testing-library/jest-dom/vitest'` in a file listed in `test.setupFiles` or in each test file that uses them. The root entry targets Jest. For type checking, include the TypeScript setup file in `tsconfig.json` or add `@testing-library/jest-dom/vitest` to `compilerOptions.types`. The `types` entry loads declarations only. With jest-dom `<8` or `TS2428`/`TS2320` in `node_modules` `.d.ts` files, set `skipLibCheck: true` and verify matcher types in `.ts` files with `@ts-expect-error` probes. For global test types without a direct `vitest` dependency, use `"vite-plus/test/globals"` in `tsconfig.json` `types` instead of `"vitest/globals"`.
- Migrating from Jest? Follow `node_modules/vite-plus/docs/guide/migrate-jest.md`: `vp migrate` does not convert Jest tests or config. Move `jest.config.*` into `test` in `vite.config.ts` (merge `setupFiles` + `setupFilesAfterEnv` into `test.setupFiles`), convert `jest.*` to `vi` from `vite-plus/test`, rewrite `moduleNameMapper` aliases/extension regexes (anchor with `^.*` and absolute paths), remove `'jest'` from `tsconfig` `types`, and uninstall `jest`, `ts-jest`/`babel-jest`, `@types/jest`, and `jest-environment-*`.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

# Effect

This workspace uses [Effect](https://effect.website) 4, pinned in the `catalog`
in `pnpm-workspace.yaml` and currently on a release candidate. Before writing
Effect code, read `packages/effect-vcard/node_modules/effect/AGENTS.md` in
full (any package's `node_modules/effect/`; there is no root
`node_modules/effect` under pnpm isolation), and search
`packages/effect-vcard/node_modules/effect/src` for anything it does not cover.

Two things about this version are worth knowing before designing anything on
top of it, both found the hard way while building
`packages/effect-xml-codec`:

- **The schema derivations are internal.** `toCodecJson`, `toCodecIso` and
  `toCodecStringTree` walk a schema AST through `SchemaAST.replaceEncoding` and
  a per-node `recur` walker, both `/** @internal */` and stripped from the
  published `.d.ts`; `./internal/*` is not on the export map. A derivation of
  your own cannot reuse them, and casting over `effect/SchemaAST` to reach them
  pins a library to one patch release.
- **`Schema.decodeTo` declares its transformation getters backwards.** It types
  `decode` as `To.Encoded → From.Type` and `encode` as `From.Type →
  To.Encoded`, and its implementation runs them the other way round. Every use
  inside Effect's own source is a target that is a `Declaration` or a primitive
  — where `Type` and `Encoded` coincide and the inversion is invisible — so
  composing two genuine codecs through it silently needs casts. `test/`
  behaviour, not the types, is what to trust here.

# Packages

This is a pnpm workspace. Each library under `packages/` was its own repository
before the monorepo and keeps its own `README.md`, `LICENSE`, and
`CHANGELOG.md`; package-specific rules live in this file below.

- `packages/effect-coda` — `@endevops/effect-coda`, the CODA parser.
- `packages/effect-flowin` — `@endevops/effect-flowin`, the Flowin SDK. It vendors
  the distilled codegen as a git submodule at `vendor/distilled`; run
  `git submodule update --init` after cloning.
- `packages/effect-xml-codec` — `@endevops/effect-codec-xml`, the XML codec.
- `packages/effect-iban` — `@endevops/effect-iban`, IBAN/BBAN/BIC validation. Its
  SWIFT registry tasks live in the package's own `mise.toml`.
- `packages/effect-vcard` — `@endevops/effect-vcard`, the vCard codec (2.1, 3.0, 4.0).
- `packages/oxlint-config` — `@endevops/oxlint-config`, the shared Oxlint preset.
- `packages/peppol-schema` — `@endevops/peppol-schema`, the PEPPOL BIS Billing
  3.0 Schema models, imported from `Endevops/Peppol-Schema` with its history
  rewritten under the package prefix (see its section below).
- `packages/benchmarks` — private benchmark project, never published.

Reach for the workspace root for anything shared: dependencies belong in the
`catalog` in `pnpm-workspace.yaml`, lint/format/test settings in the root
`vite.config.ts`, compiler options in `tsconfig.shared.json`. A package-level
`vite.config.ts` holds only `pack` settings. Never add a relative import across
package boundaries — depend on the package name instead.

# Versioning

Packages version independently through Nx Release, cut automatically by CI
on push to `master` (see `docs/versioning.md`). A commit touching one package
releases only that package, with a `<project>-v<version>` tag. Never edit a
released `version` field or create release tags by hand.

# Benchmarks

Benchmarks are Vitest benchmarks, not scripts. A file named `*.bench.ts` is
collected by the benchmark project, which `vp test` skips and `vp test bench`
runs alone.

Benchmarks are **manual-only** (maintainer decision): CI never runs them, no
threshold gates them, and no baseline is stored — results exist only for the
person running them. Run them by hand when a change touches codec, render,
parse, or naming performance, or when investigating a reported slowdown.
No build is needed first: `vp test bench` runs under Vite, which always
resolves workspace packages through the `development` condition to `src/`
(only `NODE_ENV=production` would select the default condition's gitignored
`dist/`), so benchmarks measure current source. Full steps and how to read
the comparison rows live in `packages/benchmarks/README.md`.

- `vp run bench` — every benchmark in the workspace (`vp test bench` under the hood).
- `vp -C packages/benchmarks test bench` — the benchmark project. `vp -C packages/benchmarks test bench -t <name>` narrows by test name.
- `vp check` covers `bench/` like any other source: the benchmark package's
  `tsconfig.json` already lists `bench/**/*.ts` in `include`, so a benchmark that
  stops type-checking fails the review checklist like anything else.

Two things the Vitest benchmarking guide warns about, both of which the existing
files already handle and any new one needs to:

- **A discarded result is a result the JIT may delete.** Fold it into a
  module-scope counter and read that back in `afterAll`, or the benchmark
  measures nothing and reports a very fast number.
- **`bench` is a test-context fixture, not an import.** Vite+ 1.0 bundles
  Vitest 5, which dropped the top-level `bench` the v4 files imported. A
  benchmark is a `test` that takes `bench` off its context and registers its
  workloads inside:

  ```ts
  test('encoding — a small document', async ({ bench }) => {
    await bench.compare(bench('this codec', measure(...)), bench('fast-xml-builder', measure(...)), BUDGET);
  });
  ```

  One `test` per configuration, with `bench.compare` over the workloads in it,
  so the printed table is the comparison and the fastest row is marked; a
  single workload calls `bench(name, fn).run(BUDGET)` instead. `BUDGET` — the
  sample and warmup window — moved with the rest: `time` and `warmupTime` are
  run options in v5, handed to `run` or `compare`, not to `bench` itself. A
  benchmark option that moved without being noticed is a silently changed
  measurement, so check the durations after a Vite+ upgrade rather than
  assuming the numbers mean what they meant.

A third thing the guide does not warn about, and the one that actually bit:

- **A benchmark is a `test`, and a `test` has a 60s timeout.** Tinybench runs a
  task until either `time` elapses _or_ `iterations` samples are collected —
  whichever comes last — and its defaults are `time: 1000` with
  `iterations: 64`. A workload heavy enough to outrun the time window (a
  full-document parse of a large fixture, say) is therefore run 64 times
  regardless, and 64 samples of a one-second task is a minute of work in a
  suite that cannot exceed 60. The fix is to pin `iterations` on any suite
  whose single iteration is not tens of microseconds — `iterations: 3` samples
  a slow task three times, and a longer `time` window still smooths the sample.
  Every benchmark budget now pins `iterations: 3` with a comment saying why,
  because the large-document and large-text rows already run hundreds of
  microseconds to milliseconds per iteration. Keep the pin when adding a
  suite whose workload is not tens of microseconds.

# Git

- After a task runs and its checks pass, commit the work. Do not wait to be asked.
- Skip the commit when the user says not to commit, or when there is nothing worth committing (no file changes).
- Never push. Leave the commit on the current branch for the user to review.
- Before committing, review the diff and leave out unrelated changes, secrets, and generated noise.
- One logical change per commit. Don't fold unrelated edits into a single commit.
- If a commit hook rewrites files (formatter, linter), re-stage and amend rather than starting a new commit.

## Commit messages

Every commit message follows [Conventional Commits](https://www.conventionalcommits.org/)
with the [Angular convention](https://github.com/angular/angular/blob/main/contributing-docs/commit-message-guidelines.md).
The subject and any scope are lowercase, the subject is imperative and under 72
characters, and no line in the body exceeds 100 characters.

```
<type>(<scope>): <subject>

<body>

<footer(s)>
```

- **`type`** — one of `feat`, `fix`, `perf`, `refactor`, `docs`, `style`, `test`,
  `build`, `ci`, `chore`. Use `docs` for documentation-only changes, `chore` for
  things that touch no source or tests (tooling, dependencies, generated files).
- **`scope`** — optional, but include it when the change is confined to one
  package or area: `refactor(builder): make XMLBuilder an Effect service`,
  `perf(effect-xml-codec): resolve names without an Effect per call`. Omit it for
  workspace-wide changes.
- **`subject`** — imperative mood, no leading capital, no trailing period. "add",
  not "added" or "adds".
- **`body`** — optional. Separate it from the subject with one blank line, and
  explain what and why rather than repeating the diff.
- **`footer`** — optional. Reference issues (`Refs #123`) or note a breaking
  change.
- **Breaking changes** — mark them with `!` after the type or scope
  (`feat(api)!: drop the legacy parse entry point`) and add a
  `BREAKING CHANGE: <description>` footer.
- Match the existing history: `refactor(parser): make XMLParser an Effect service`,
  `fix(parser): stop the parse benchmarks timing out`, and
  `docs: record the effect-services refactor progress`.

# Package rules

Each package below is a single private TypeScript package (despite the monorepo
layout) using `pnpm` + Vite+ (`vp`). Node 26.15.0 and pnpm 12.29.0 are pinned
in `mise.toml` (Node also in `.node-version` and CI; pnpm also in
`packageManager`). Run
`pnpm install` first: `prepare` patches `tsc` with `@effect/tsgo` and generates
the Vite+ config, so `pnpm typecheck` is wrong without it.

Shared package rules:

- `pnpm check` runs format + lint only (type-aware lint via
  `lint.options.typeAware`, but no `tsc`); `pnpm typecheck` is a separate step
  and must be run explicitly. Run the gate through the npm script
  (`pnpm check && pnpm typecheck`), not `vp check` directly: only `effect-tsgo`
  resolves the patched type-aware linter. `pnpm check:fix` auto-fixes
  format/lint; `pnpm fmt` / `pnpm lint` run either alone.
- Tests run with `pnpm test` (single file / test:
  `pnpm test src/<file>.spec.ts [-t "pattern"]`), coverage with
  `pnpm test:coverage`, build with `pnpm build`.
- `test.isolate` is off in `vite.config.ts`; don't rely on module-level mutable
  state across tests.
- Import rules (enforced as errors): always include the `.ts` extension;
  cross-directory imports in `src/` must use the `#/*` alias (`#/index.ts`),
  never relative parent paths (`import/no-relative-parent-imports`); type-only
  imports must be separate `import type { … }` statements;
  `typescript/no-explicit-any` is an error; `noUncheckedIndexedAccess` +
  `exactOptionalPropertyTypes` are on, so tests use `!`/assertions rather than
  relaxed tsconfig options. Packages are ESM (`"type": "module"`); do not
  introduce CommonJS.
- Quality gates: the pre-commit hook runs `vp staged`, which includes
  `effect-tsgo vp check --fix` (or `vp check --fix` in `effect-coda`) and a
  `fallow --changed-since HEAD --type-aware --fail-on-findings` pass. If a change
  trips fallow, fix the issue rather than raising thresholds or adding an
  override. Fallow commands: whole-project scan `pnpm fallow`, changed-code gate
  `pnpm fallow:audit --base master`.
- Never commit `dist/`, `coverage/`, `.generated-specs/`, or generated
  `.vite-hooks/_` output.

## effect-iban

Effect-native IBAN, BBAN and BIC library for TypeScript.

| Task                                                      | Command                                              |
| --------------------------------------------------------- | ---------------------------------------------------- |
| CLI                                                       | `pnpm cli <registry\|iban\|bic> ...`                 |
| Regenerate the country table from `registry/registry.txt` | `mise run registry:build` (`registry:check` to diff) |

Toolchain notes:

- Tests use `@effect/vitest` (`it.effect`) and are colocated as `src/*.spec.ts`.
- `effect/cli` is part of Effect v4 (`effect/cli/Command`), not a separate package.

Architecture:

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

- Every IBAN/BBAN entry point normalizes the same way (strip spaces, dashes
  and dots, uppercase) before validating; BIC schemas uppercase on decode.
  The decision table lives in the package README. Keep the split gone.
- The registry is deep-frozen and immutable. Extend it with `withCountry` /
  `withBBANValidation` and pass it through `{ registry }`; never reintroduce
  a mutable global. A usable country needs both `chars` and `bbanRegexp`.
- `CountrySpec` is optional-field data; the BBAN validator is separate because
  functions cannot live in a `Schema`.

Tests: `src/iban.spec.ts` covers all registry samples, error codes, extraction
and formatting, plus the registry extension tests. `src/bic.spec.ts` covers BIC
validation, extraction and parsing.

## effect-flowin

Effect SDK for the Wolters Kluwer Flowin e-invoicing API. `src/services/` is
generated from `spec/openapi.json`; everything else in `src/` is hand-written.

| Task                                       | Command              |
| ------------------------------------------ | -------------------- |
| CLI (built file, needs `pnpm build` first) | `pnpm cli <command>` |
| Regenerate the client                      | `pnpm generate`      |
| Convert the spec only                      | `pnpm convert`       |

Toolchain notes:

- `vendor/**` and `src/services/**` are excluded from format and lint.
  `vendor/distilled` is the upstream codegen submodule; `src/services` is
  generated.
- Tests use `@effect/vitest` (`it.effect`, `layer`) and are colocated as
  `src/*.spec.ts`.
- Effect HTTP and `@effect/platform-node` APIs still live in Effect's unstable
  namespace, which the client intentionally uses. `effecttsgo/unstable-api-usage`
  is off for `src/**/*.ts`; the generation scripts also disable the
  parent-import and `any` rules because they call vendored code.

Architecture:

| Path                     | Role                                                                                                                                                                                                                                                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`           | Public surface: re-exports the hand-written modules and every generated operation and type.                                                                                                                                                                                                                      |
| `src/services/flowin.ts` | **Generated** operations, request/response types, per-status error classes. Never edit.                                                                                                                                                                                                                          |
| `src/credentials.ts`     | OAuth2 client-credentials token cache and the mutual-TLS `FlowinHttpClient`; `CredentialsFromEnv` reads the `FLOWIN_*` variables; `credentialsWithOverrides` merges per-value overrides (the CLI flags) over them.                                                                                               |
| `src/protocol.ts`        | Flowin's JSON:API wire details over the distilled REST protocol: bearer token, media type, error envelope, and routing every send through `FlowinHttpClient`.                                                                                                                                                    |
| `src/errors.ts`          | Common HTTP errors re-exported from core, plus `UnknownFlowinError`, `FlowinParseError`, the per-kind token errors, and the service error union.                                                                                                                                                                 |
| `src/retry.ts`           | Per-SDK `Retry` service and the `transient`, `throttling`, `none`, and `policy` helpers.                                                                                                                                                                                                                         |
| `src/traits.ts`          | Re-exports the distilled trait vocabulary the generated module imports.                                                                                                                                                                                                                                          |
| `src/cli.ts`             | `effect/cli` entry point, packed to `dist/cli.mjs` and exposed as the `effect-flowin` bin. Registers the credential flags as global settings, so `--help` needs no env.                                                                                                                                          |
| `src/commands/`          | One command group per domain (`suppliers`, `peppol`, `zoomit`, `reporting`), every command described with its endpoint. `run.ts` holds the global credential settings, the shared described arguments, and `call` (resolve flags over env, run, print JSON, report failures on stderr). Factories take no layer. |
| `scripts/convert.ts`     | OpenAPI → Smithy conversion, media-type normalization, patches, and explicit telemetry defaults.                                                                                                                                                                                                                 |
| `scripts/generate.ts`    | Smithy → Effect SDK compilation and Flowin's provider `SdkSpec`.                                                                                                                                                                                                                                                 |
| `spec/openapi.json`      | Upstream Flowin OpenAPI document.                                                                                                                                                                                                                                                                                |
| `patches/`               | JSON patches that model raw XML bodies, raw document responses, and the optional integrator header.                                                                                                                                                                                                              |

Domain gotchas:

- Flowin requires mutual TLS on every request, including the token request.
  `FlowinHttpClient` exists so an ambient `HttpClient.HttpClient` is never used;
  keep it that way when adding transport code.
- The generated operations take a JSON:API `data` member. Outbound Peppol
  document operations take a pre-serialized XML string and must send it verbatim
  as `application/xml` (the `bodyMediaType` patch and the protocol's media-type
  filter).
- `Credentials` is `{ resolve, invalidate, requestTimeoutMillis? }`: `resolve`
  yields the current token per request, `invalidate` drops the cached token
  (the protocol calls it after a 401, then remints and retries once), and the
  timeout bounds each protocol attempt. The token cache is per layer value, so
  token reuse depends on providing the same layer.
- Telemetry values are set explicitly in `scripts/convert.ts`. The converter's
  defaults derive them from the package name, which would produce awkward span
  names.

Generation:

- Do not hand-edit `src/services/*`. Fix the Smithy model with a patch in
  `patches/` and rerun `pnpm generate`.
- The converter and compiler live in the `vendor/distilled` git submodule:
  `.generated-specs/` is gitignored.
- `git submodule update --init` is required before `pnpm generate`; keep the
  submodule pinned to the commit the generated output was produced against.
- The OpenAPI converter only understands `application/json`, so
  `scripts/convert.ts` rekeys `application/vnd.api+json` before conversion and
  the XML patches restore the real media type.
- Regeneration formats `src/services` with Oxfmt defaults, then the file is
  excluded from the repo formatter. Do not commit unrelated whitespace changes
  to the generated module.

Tests:

- `src/credentials.spec.ts` drives a scripted `HttpClient`: it asserts the token
  cache, the bearer header, JSON:API media types, verbatim XML bodies, typed
  errors, and that an ambient `HttpClient` is never used.
- Tests provide `TestHttp`, `TestFlowinClient`, and `TestCredentials` rather
  than the production mutual-TLS layer.
- `src/cli.spec.ts` runs the real command tree with no injected layer (commands
  take none): help paths, the missing-config error, flag-over-env precedence
  against a closed local port, and `resolveCredentialsConfig` merging.
  Network-touching cases use `it.live`; under `it.effect` the TestClock blocks
  the token cache timeout. The `cli` script runs `dist/cli.mjs`, not
  `src/cli.ts`: Node cannot strip types from the vendored TS the bun-condition
  export resolves to.
- New protocol behaviour (media types, error envelopes, token caching) needs a
  spec in `credentials.spec.ts` or a new `src/*.spec.ts`.

Quality gates: `.fallowrc.jsonc` keeps its exclusions narrow and reasoned:
`vendor/**` is the upstream submodule, generated output and tooling are outside
the health budget, and `src/protocol.ts` has one explicit CRAP override because
static CRAP has no coverage input in the hook. Do not widen these without a
matching note.

## effect-coda

Effect-based parser for CODA files (Belgian bank statements). No `.github`
workflows exist; the gate is local plus the pre-commit hook.

This package's auto-fix command is `pnpm exec vp check --fix`.

Architecture:

| File                 | Role                                                                                                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/parser.ts`      | Ordered record state machine over fixed 128-character records; record types `0,1,2,3,4,8,9`. Contains `decodeCodaResult` (internal, collects every `SchemaIssue`).                             |
| `src/structured.ts`  | Annex III structured-communication decoder: one Match table over format codes (100–127, non-contiguous), field offsets inline. Unknown codes decode to `unknownStructured` instead of failing. |
| `src/fields.ts`      | Shared scalar `Schema` codecs for fixed-width fields (digits, amounts, signs, dates, times, currencies, account structures).                                                                   |
| `src/schema.ts`      | Effect `Schema` models for documents and decoded payloads. This is the public model surface.                                                                                                   |
| `src/from-string.ts` | `CodaDocumentsFromString(options?)`, decode-only Schema factory (encoding back to text is intentionally forbidden).                                                                            |
| `src/index.ts`       | Public surface: the model schemas plus the `CodaDocumentsFromString` codec factory. Everything else is internal.                                                                               |

Domain gotchas:

- CODA dates are `DDMMYY` with no century; `yearBase` (default `2000`) is an
  application choice, not part of the standard. It is threaded into
  `structured.ts` too.
- Amounts are parsed as integer thousandths (`milli`) for exact debit/credit
  totals; trailer totals are verified against the detail-0000 movement sums, and
  the trailer record count against the number of countable records.
- Any new record-type behavior must keep the ordered state machine: errors are
  reported as `SchemaIssue` values, not thrown, per record.
- Public failures are standard `SchemaError` values. Do not reintroduce tagged
  error classes or public parse functions; the public API is only the model
  schemas and `CodaDocumentsFromString`.

Tests and fixtures:

- Fixtures in `src/fixtures/*.coda` are real fixed-width files: **every line
  must be exactly 128 characters**. Build modified lines with the existing
  `pad`/`replaceAt` helpers in `parser.spec.ts` instead of retyping them.
- Assert issue messages through `decodeCodaResult` (internal) or
  `Schema.decodeEffect(CodaDocumentsFromString())(input, { errors: 'all' })`.
  Format `SchemaIssue` values with `SchemaIssue.makeFormatterDefault()`.

Quality gates: `src/parser.ts` splits the record-ordering state machine into one
handler per record type (`RECORD_HANDLERS`), and `src/structured.ts` keeps one
entry per Annex III format code (`FORMAT_DECODERS`). Both stay under the default
fallow health thresholds, so `.fallowrc.jsonc` carries no `thresholdOverrides`.

## peppol-schema

Effect Schema models for PEPPOL BIS Billing 3.0: Invoice, CreditNote,
InvoiceResponse and MessageLevelResponse XML, with generated code lists,
Schematron rules and identifier validations. Imported from
`Endevops/Peppol-Schema` at `2d922ae` (never released from that repo): its
history was rewritten under `packages/peppol-schema/` with git-filter-repo and
merged as a second parent, so `git log --follow` and blame traverse the
pre-import history. The npm ledger carried over at the last published version:
`package.json` is `0.3.2` and the import commit is tagged
`peppol-schema-v0.3.2` (baseline; nothing publishes on import because that
version is already on npm). Licensed Apache-2.0. XML encode/decode goes
through the workspace `@endevops/effect-codec-xml` (devDep `workspace:*`, peer
`^0.2.1`).

| Task                                 | Command                                                         |
| ------------------------------------ | --------------------------------------------------------------- |
| Regenerate code lists (requires bun) | `pnpm generate`                                                 |
| Translations CLI                     | `pnpm exec vp pack` builds `dist/bin/generate-translations.mjs` |

Architecture:

| Path                          | Role                                                                                    |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| `src/index.ts`                | Public surface: document schemas plus the PII helpers.                                  |
| `src/schemas/`                | Effect Schema models; source of truth for document shapes.                              |
| `src/decoders/`               | Effect Schema decoders mirroring `schemas/`.                                            |
| `src/values/`                 | Generated code-list enums. Do not hand-edit; regenerate with `pnpm generate`.           |
| `src/schematron/`             | Schematron rule checks over decoded documents.                                          |
| `src/peppol-validations/`     | Identifier validations (VAT, IBAN, organisation numbers, ...).                          |
| `src/constants/`              | Document type, process and profile identifiers per document kind.                       |
| `src/invoice-response-codes/` | Invoice Response status/reason codes.                                                   |
| `scripts/values/`             | Code-list generators (bun). `scripts/generate-translations.ts` is the packed bin entry. |
| `test/`                       | `custom-matchers.ts` (Vitest `setupFiles`), fixture XML under `test/files/`, snapshots. |

Domain gotchas:

- Never import the barrels `#/index`, `#/schemas`, `#/values`, `#/peppol-validations`,
  `#/constants`, `#/schematron` or `#/effect` from inside the package; import the
  specific file (root lint `no-restricted-imports` override for this package).
- Opaque structs use `opaque<Self>()(Schema.Struct({...}))` from
  `#/schemas/utils/opaque.ts`, never `Schema.Opaque` (doubles `dist/*.d.ts` emit).
- Generated value maps are annotated `Record<XxxKeys, ...>` so `dist/values.d.ts`
  collapses to an index signature. Keep this pattern in any new generator.
- `src/**/*.int.spec.ts` are the schematron integration suites (fixture corpora
  under `test/files/schematron`); the java-comparison suite in
  `run-all-rules.int.spec.ts` is `describe.todo` and needs no container unless revived.

Tests: root Vitest project `@endevops/peppol-schema` (setupFiles
`test/custom-matchers.ts`, 10s hook / 30s test timeouts). Adding a fixture:
drop XML under `test/files/v3/<category>/`, register the path in the spec's
`files` array, run `vp test run -u` to write the snapshot.

## Fallow task map

Use fallow for code-quality, cleanup, and setup tasks in this repository.
Fallow checks the changed code before each `git commit` and `git push`. In
Claude Code and Codex, a PreToolUse hook from `fallow agent install` runs this
check and blocks the command when the verdict is `fail`. Other agents run the
check themselves: `fallow audit --format json --quiet --explain --gate-marker agent`.
If the verdict is `fail`, fix the reported findings before you try again. A JSON
runtime error such as `{ "error": true, ... }` does not block.

Audit defaults to `gate=new-only`: only findings introduced by the current
changeset affect the verdict. Inherited findings on touched files are reported
under `attribution` and annotated with `introduced: false`, but do not block
the commit. Set `[audit] gate = "all"` in `fallow.toml` to gate every finding
in changed files.

For non-skill agents, treat the task map below as the local onboarding source:
run the listed fallow command before destructive edits, before commits, and
before pull request handoff.

| When the agent is about to...                                        | Run                                                                                                                                                             |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| delete an "unused" export or file                                    | `fallow dead-code --trace <file>:<export>`                                                                                                                      |
| prove a TypeScript symbol's exact consumers before refactoring       | `fallow dead-code --type-aware --symbol-impact <file>:<export-or-class.method>`                                                                                 |
| find how one module reaches another                                  | `fallow trace --path <from> <to>` (Reports `reachable: false` instead of failing when no import path exists; type-only hops are reported, not skipped.)         |
| delete an "unused" dependency                                        | `fallow dead-code --trace-dependency <name>`                                                                                                                    |
| migrate a dependency                                                 | `fallow trace --dependency <name> --sites` (Counts each imported name, follows one hop through project wrappers, and counts each use that it cannot resolve.)   |
| commit or open a PR                                                  | `fallow audit --base <ref>`                                                                                                                                     |
| read a diff before approving it                                      | `fallow audit --base <ref> --brief` (orientation, never gates: deterministic and always exit 0, unlike the audit row)                                           |
| prioritize refactoring                                               | `fallow health --hotspots --targets`                                                                                                                            |
| ask who owns code                                                    | `fallow health --ownership`                                                                                                                                     |
| check untested-but-reachable code                                    | `fallow health --coverage-gaps`                                                                                                                                 |
| improve or check the tests of a change                               | `fallow mutation --plan --base <ref>` (The plan runs no code. Without `--plan`, the command runs the project tests against each mutant, so ask the user first.) |
| consolidate duplication                                              | `fallow duplication --trace dup:<fingerprint>`                                                                                                                  |
| find feature flags                                                   | `fallow flags`                                                                                                                                                  |
| check which architecture rules apply to a file before changing it    | `fallow guard <files>`                                                                                                                                          |
| check import cycles, boundaries and policy rules after changing code | `fallow architecture`                                                                                                                                           |
| surface security candidates                                          | `fallow security`                                                                                                                                               |
| understand a finding                                                 | `fallow explain <issue-type>`                                                                                                                                   |
| scope a monorepo                                                     | `--workspace <glob> / --changed-workspaces <ref>` (global flags, prefix any command)                                                                            |

<!-- BEGIN @tanstack/oracles (template 9) -->

## Oracle tests

This repository tests its design with `@tanstack/oracles`. An oracle
captures the code's design as laws and enforces them against an independent
model. Work oracle first, production second.

**Who owns what.** The laws belong to the people who maintain this
repository: what the code promises, the authority for each promise, and its
limits. Propose a law, but do not adopt or change one without their
approval. The production code that the oracles own is yours. Whenever you
change it, do a good job, not a minimal or lazy one: the fast, small,
elegant version, as an optimizing compiler for the oracle would write it.
Anything that keeps every oracle passing is allowed, so a big refactor is
fine when it makes the code better; the oracle is the review. Keep it in
proportion to the task: improve the code the work touches, and when you see
a larger win elsewhere, offer it instead of turning the task into a long
optimization project.

**How the work goes.**

- **Probe first.** Before you propose anything, call the real code with
  small scripts and show what they print. Every law and every finding comes
  with a probe that can be rerun.
- **Propose the laws, then build only the approved ones.** Each law is a
  "For every …" sentence with where its promise is written: the docs, a
  test, or a maintainer's decision. A question nobody has decided is fine:
  state it as a limit.
- **Red first, like TDD, but the oracle goes red.** A bug becomes a law and
  a history that fail on the unchanged code. Then fix production at once,
  and show the run going green.
- **Never weaken or quarantine an oracle:** no skip, no `test.fails`, no
  loosened expectation, no switch that turns a check off.
- **Build the strongest model the laws need.** Compare every observable
  result they speak about. The model states the rule a user relies on,
  never the code's algorithm, even when the docs describe that algorithm.
  Give each law a calibration: a wrong answer the check must reject.
- **Run the oracles only through the gap check, never Vitest alone.** It
  prints each owner file's result first, then each gap as it is judged, and
  ends with one `oracle-gaps: done` line. A run
  can take minutes: run it in the background with `oracle-gaps start` (it
  prints the run's pid and its own log's path) and wait with `oracle-gaps
  watch --log <path> --pid <n>`, which blocks until a line to act on
  arrives (a failing oracle of the baseline, the baseline's decisive line,
  `blocked`, a `gap`, or `done`) or the run ends, acting on a failure
  first. Never poll the log on a tight timer or a scheduled-wakeup loop,
  and do not wake on `progress` or `busy` lines. Stop a run only with
  `oracle-gaps stop --pid <n>`, the pid `start` printed, never by name.
- **Green is not done.** A gap is a change to code a property lists that no
  law notices. Code no property lists is uncovered design: report it and ask
  whether to design it now. Never narrow an `owns` list to remove a gap.
  There are no equivalent mutants: never call one equivalent.
  Widen the histories or the check until the oracle sees it, and keep going
  until a bug or a design question turns up.
- **Report classes of bugs:** the rule broken, and the measured share of
  generated inputs that break it. Never call one minor.

**Skills.**

- To explore an area of the code (or the whole repository), find where an
  oracle would help, or propose a new one, read
  `node_modules/@tanstack/oracles/skills/oracles-explore/SKILL.md` in full
  and follow it.
- Before you create or change an oracle, or change production code that an
  oracle owns, read `node_modules/@tanstack/oracles/skills/oracles-design/SKILL.md`
  in full and follow it.
- Before you review oracle work, read
  `node_modules/@tanstack/oracles/skills/oracles-review/SKILL.md` in full.
- Before you act on review findings, read
  `node_modules/@tanstack/oracles/skills/oracles-evaluate-review/SKILL.md` in
  full.
- When the developer keeps asking about a promise, is surprised by a
  result, or types `/oracles-explain`, read
  `node_modules/@tanstack/oracles/skills/oracles-explain/SKILL.md` in full
  and follow it.
- When the developer asks for a picture, a visualization, or a diagram of
  an oracle history, a bug, a set of runs, or a law question, or types
  `/oracles-visualize`, read
  `node_modules/@tanstack/oracles/skills/oracles-visualize/SKILL.md` in full
  and follow it.
- Lint: not available here (typescript-eslint does not support this repo's
  TypeScript 7, so the oracles ESLint preset cannot parse these files; the
  repo Oxlint gate still applies to production code).
- Typecheck each oracle file after you edit it (Vitest strips types without
  checking them).
- Oracle files: `packages/*/src/**/*oracle*.test.ts`. Gap check, per
  package: `pnpm exec oracle-gaps --package packages/<pkg> --source
  <comma-separated owned sources> --config vitest.oracle.config.ts
  --tsconfig tsconfig.json --seed 20261214`.

<!-- END @tanstack/oracles -->
