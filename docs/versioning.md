# Versioning strategy

Semantic versioning driven by **Conventional Commits**, executed by
[**release-please**](https://github.com/googleapis/release-please) in CI. There
is no manual version bumping.

## Model

- **One version per package, independently.** Each publishable package under
  `packages/` is its own release unit, configured in
  `release-please-config.json` and seeded in `.release-please-manifest.json`.
  A change confined to `packages/effect-coda` releases only
  `@endevops/effect-coda`.
- **Tags** are `<component>-vMAJOR.MINOR.PATCH` (e.g. `effect-flowin-v<version>`),
  where `<component>` is the package's entry in the config, and are the version
  ledger release-please reads on the next run. They are never deleted by hand.
- **`node` release type.** release-please rewrites the package's `package.json`
  version, writes `packages/<pkg>/CHANGELOG.md`, and the `node-workspace`
  plugin bumps dependent packages when an internal dependency changes.
- **Versions carried over.** The manifest is seeded at the versions the packages
  had in their original repositories, so existing published versions are never
  re-issued. The manifest (mirrored in each package's `package.json`) is the
  single source of truth for current versions; they are not repeated here.
- **No major bumps.** Every package is kept below `1.0.0` (each old major was
  folded into the minor: `3.0.0` → `0.3.0`, `2.0.0` → `0.2.0`, `1.1.1` →
  `0.1.1`). While a package is pre-major, `bump-minor-pre-major` demotes a
  breaking change to a minor bump and `bump-patch-for-minor-pre-major` demotes
  a feature to a patch bump, so release-please only ever bumps minor or patch.
  Both flags are set at the top level of `release-please-config.json` and
  repeated per package. Do not let a package reach `1.0.0` unless a major bump
  is intended: past `1.0.0` those flags stop applying and a breaking change
  bumps major again.

## Bump rules

| Commit message                                                                | Bump       |
| ----------------------------------------------------------------------------- | ---------- |
| `feat!:` / `fix!:` / `BREAKING CHANGE:` footer                                | MINOR      |
| `feat:`                                                                       | PATCH      |
| `fix:`, `perf:`                                                               | PATCH      |
| `build:`, `chore:`, `ci:`, `docs:`, `refactor:`, `revert:`, `style:`, `test:` | no release |

All packages are below `1.0.0`, so a `feat:` bumps the patch version and a
breaking change bumps the minor version (`bump-patch-for-minor-pre-major` and
`bump-minor-pre-major` in `release-please-config.json`, set top-level and per
package). Major is never bumped by a commit message. Breaking changes are
still expressed with `!` after the type or a `BREAKING CHANGE:` trailer; they
just land as a minor bump while the package stays pre-major.

Scopes identify the package a commit touches (`fix(parser): ...`) but do not
route releases: release-please decides from the changed file paths.

## Branch -> channel mapping

| Branch          | Release behaviour                                    |
| --------------- | ---------------------------------------------------- |
| `master`        | Stable releases and GitHub Releases per package      |
| everything else | release-please only opens the release PR on `master` |

## What CI does

`.github/workflows/ci.yml` is the one pipeline for the repo. Its `check` job
runs `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm check` (format
and type-aware lint — no `tsc`; CI runs no separate typecheck step), and
`pnpm test` on pushes to `master`/`develop`, on pull requests, and on manual
dispatch.

On `master` (or manual dispatch) the same workflow's `release-please` job
runs release-please. In manifest mode it maintains one combined open release
PR that accumulates the pending bumps and changelogs for every package
(`separate-pull-requests` is not set in `release-please-config.json`);
merging it writes the versions, commits the changelogs, and creates the
`<component>-v<version>` tags and GitHub Releases.

The same workflow then publishes. `release-please` reports which package paths
it released in this run, and a matrix job publishes each one to npm on its own,
so a push that releases three packages runs three independent publishes, each
with that package's own version. Publication uses **npm trusted publishing
(OIDC)**: the job requests a GitHub OIDC token (`id-token: write`) and pnpm
exchanges it for a short-lived npm token. There is no `NPM_TOKEN` secret. The
packages' `publishConfig` already sets `access: public` and `provenance: true`.

### npm-side setup for trusted publishing

Trusted publishing is configured per package on npmjs.com, under the package's
**Settings → Trusted publishing**, with:

| Field         | Value          |
| ------------- | -------------- |
| Publisher     | GitHub Actions |
| Organization  | `Endevops`     |
| Repository    | `effect`       |
| Workflow file | `ci.yml`       |
| Environment   | _(empty)_      |

The workflow file name must match exactly, and the repository/organization must
match the `repository` field in each `package.json`. A package must already
exist on npm before trusted publishing can be configured for it, so a brand-new
package needs one bootstrap publish with a token (or manually) first.

## Manual operations

| Goal                        | How                                                                              |
| --------------------------- | -------------------------------------------------------------------------------- |
| Cut a patch for one package | Merge a `fix:` commit that touches that package's paths                          |
| Cut a feature release       | Merge a `feat:` commit for that package (still a patch bump while pre-major)     |
| Cut a breaking release      | Merge a commit with `BREAKING CHANGE:` / `feat!:` (a minor bump while pre-major) |
| Force a version             | Set `"release-as"` on that package in the config                                 |
| Release no version          | Use `chore:`, `ci:`, `test:`, etc.                                               |

Only an explicit `Release-As:` commit or `"release-as"` can cross `1.0.0`;
do not use either to force a version below `1.0.0` past this policy.

Do **not** tag releases by hand: a hand-made tag desynchronises the manifest,
the changelog and the next release PR.

## Configuration files

| File                            | Purpose                                              |
| ------------------------------- | ---------------------------------------------------- |
| `release-please-config.json`    | Per-package components and release type              |
| `.release-please-manifest.json` | Last released version per package                    |
| `.github/workflows/ci.yml`      | Check/test, release PR on `master`, then npm publish |

## Related

- [Conventional Commits specification](https://www.conventionalcommits.org)
- [release-please docs](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md)
- [npm trusted publishing](https://docs.npmjs.com/trusted-publishers)
