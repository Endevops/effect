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
- **Tags** are `<component>-vMAJOR.MINOR.PATCH` (e.g. `effect-flowin-v1.2.0`),
  where `<component>` is the package's entry in the config, and are the version
  ledger release-please reads on the next run. They are never deleted by hand.
- **`node` release type.** release-please rewrites the package's `package.json`
  version, writes `packages/<pkg>/CHANGELOG.md`, and the `node-workspace`
  plugin bumps dependent packages when an internal dependency changes.
- **Versions carried over.** The manifest starts at the versions the packages
  had in their original repositories (`effect-coda` 0.1.0, `effect-flowin`
  1.1.0, `effect-codec-xml` 0.1.3, `effect-iban` 0.1.0), so existing published
  versions are never re-issued. `oxlint-config` is new and starts at `0.0.0` in the manifest; its
  first release is cut from its first release-worthy commit.

## Bump rules

| Commit message                                                                | Bump       |
| ----------------------------------------------------------------------------- | ---------- |
| `feat!:` / `fix!:` / `BREAKING CHANGE:` footer                                | MAJOR      |
| `feat:`                                                                       | MINOR      |
| `fix:`, `perf:`                                                               | PATCH      |
| `build:`, `chore:`, `ci:`, `docs:`, `refactor:`, `revert:`, `style:`, `test:` | no release |

Below `1.0.0`, a `feat:` bumps the minor version (release-please's default).
Breaking changes are expressed with `!` after the type or a `BREAKING CHANGE:`
trailer.

Scopes identify the package a commit touches (`fix(parser): ...`) but do not
route releases: release-please decides from the changed file paths.

## Branch -> channel mapping

| Branch          | Release behaviour                                    |
| --------------- | ---------------------------------------------------- |
| `master`        | Stable releases and GitHub Releases per package      |
| everything else | release-please only opens the release PR on `master` |

## What CI does

`.github/workflows/ci.yml` runs `pnpm install --frozen-lockfile`, `pnpm build`,
`pnpm test`, and `pnpm lint` on every push and pull request.

`.github/workflows/release.yml` runs `release-please` on `master`. It maintains
one open release PR that accumulates the pending bumps and changelogs; merging
it writes the version, commits the changelog, and creates the
`<component>-v<version>` tag and GitHub Release.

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
| Workflow file | `release.yml`  |
| Environment   | _(empty)_      |

The workflow file name must match exactly, and the repository/organization must
match the `repository` field in each `package.json`. A package must already
exist on npm before trusted publishing can be configured for it, so a brand-new
package needs one bootstrap publish with a token (or manually) first.

## Manual operations

| Goal                        | How                                                     |
| --------------------------- | ------------------------------------------------------- |
| Cut a patch for one package | Merge a `fix:` commit that touches that package's paths |
| Cut a feature release       | Merge a `feat:` commit for that package                 |
| Cut a breaking release      | Merge a commit with `BREAKING CHANGE:` / `feat!:`       |
| Force a version             | Set `"release-as"` on that package in the config        |
| Release no version          | Use `chore:`, `ci:`, `test:`, etc.                      |

Do **not** tag releases by hand: a hand-made tag desynchronises the manifest,
the changelog and the next release PR.

## Configuration files

| File                            | Purpose                                  |
| ------------------------------- | ---------------------------------------- |
| `release-please-config.json`    | Per-package components and release type  |
| `.release-please-manifest.json` | Last released version per package        |
| `.github/workflows/release.yml` | Release PR on `master`, then npm publish |

## Related

- [Conventional Commits specification](https://www.conventionalcommits.org)
- [release-please docs](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md)
- [npm trusted publishing](https://docs.npmjs.com/trusted-publishers)
