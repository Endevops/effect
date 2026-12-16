# Benchmarks

Vitest/Tinybench suites in [`bench/`](./bench) for the workspace packages. This package is private and never published; its only job is to run the `*.bench.ts` files.

## Manual-only: no CI gate

Maintainer decision: benchmarks are **manual-only**. CI installs, builds, checks, and tests — it never runs a benchmark, and there is no threshold, stored baseline, or regression gate on these numbers. Results are for the person running them at the time, not a record the repo keeps.

Run them when:

- you changed something performance-sensitive (codec derivation, rendering, parsing, escaping, the name validators) and want a before/after comparison;
- you are investigating a reported slowdown;
- you want to sanity-check a performance claim in a pull request (paste the numbers into the PR description yourself).

Do not run them as part of a routine change: `pnpm test` skips `*.bench.ts` by design, and they are not needed to validate correctness.

## Prerequisites

From a fresh clone:

```sh
pnpm install
```

No build step is needed before benchmarking: `vp test bench` runs under Vite, which resolves `@endevops/effect-codec-xml` through its `development` export condition to `./src/index.ts` — always, even when `dist/` exists (only `NODE_ENV=production` would switch resolution to the default condition's `./dist/index.mjs`). Benchmarks therefore always measure current source. `pnpm build` only matters for running the package outside Vite, where plain Node resolution uses the default condition and the gitignored `dist/`.

## Running

```sh
pnpm bench                                            # every benchmark in the workspace (root)
pnpm -C packages/benchmarks bench                     # this package only
pnpm -C packages/benchmarks exec vp test bench -t "a small document"   # one suite by test name
```

Each `test` block compares its rows against each other and marks the fastest; `bench.compare` tables are the output. The budgets in each file pin `iterations`, keep results in a module-scope sink read back in `afterAll`, and sample over a fixed time window — see the comments there and the Benchmarks section of the root `AGENTS.md`.

## Reading the comparison rows

`bench/comparison.bench.ts` benchmarks against `fast-xml-builder`, `fast-xml-parser`, and `@nodable/flexible-xml-parser`:

- Encode rows assert byte-identical wire output against `fast-xml-builder` before measuring, so both sides are measured doing the same serialization.
- Decode rows are labelled honestly: the codec row is a schema-validated decode into the typed value, while the npm rows are bare parses with no schema validation. They are different amounts of work, and the labels say so.

`bench/codec.bench.ts` and `bench/comparison.bench.ts` share the Order/Report fixture in `bench/fixtures.ts`, so the same documents are measured in both files.
