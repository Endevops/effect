# Versioning strategy

Semantic versioning driven by **Conventional Commits**, executed by
[**Nx Release**](https://nx.dev/docs/features/manage-releases) in CI on every
push to `master`. There is no release PR and nothing to run locally: push a
releasable commit touching a package and CI cuts, tags, and publishes that
package's release.

## Model

- **One version per package, independently.** Each publishable package under
  `packages/` is its own release unit, listed in the `release.projects` array
  in `nx.json` (`projectsRelationship: "independent"`). A change confined to
  `packages/effect-coda` releases only `@endevops/effect-coda`.
- **Tags** are `<project>-vMAJOR.MINOR.PATCH` (e.g. `effect-flowin-v0.3.1`),
  set by `release.releaseTag.pattern` in `nx.json`. The `{projectName}` part
  comes from the `"nx": { "name": … }` field in each package's `package.json`,
  which strips the `@endevops/` scope. Tags are the version ledger Nx reads on
  the next run; they are never deleted by hand.
- **Current version** is resolved from the latest matching git tag on the
  current branch (falling back to the `package.json` version on disk).
- **No major bumps while pre-major.** `adjustSemverBumpsForZeroMajorVersion`
  (on by default in current Nx) folds bumps down for `0.x` packages: a breaking
  change bumps minor and a feature bumps patch, so no commit message alone can
  push a package to `1.0.0`. To graduate a package, pass an explicit specifier
  (`nx release version major`).

## Bump rules

Derived from Conventional Commit messages since each package's last tag:

| Commit message                                                                | Bump       |
| ----------------------------------------------------------------------------- | ---------- |
| `feat!:` / `fix!:` / `BREAKING CHANGE:` footer                                | MINOR      |
| `feat:`                                                                       | PATCH      |
| `fix:`, `perf:`                                                               | PATCH      |
| `build:`, `chore:`, `ci:`, `docs:`, `refactor:`, `revert:`, `style:`, `test:` | no release |

All packages are below `1.0.0`, so these are the effective bumps (see the
folding note above). The mapping lives in `release.conventionalCommits.types`
in `nx.json`. Nx assigns a commit to a package by the files it touched, so
scopes (`fix(parser): …`) are for humans, not routing.

## Cutting a release

Pushing a `feat:`/`fix:`/`perf:` (or breaking) commit that touches a package
to `master` releases it. CI runs `nx release --skip-publish`, which versions
the changed packages, writes each `CHANGELOG.md`, commits everything in one
`chore(release): publish` commit, tags that commit once per released package,
and pushes the commit and tags back to `master` — all in the same workflow
run that then publishes (see below). A push whose commits release nothing
(e.g. `chore:`-only) cuts no commit and publishes nothing.

Preview what the next push would release, without changing anything:

```sh
pnpm exec nx release --dry-run   # or: mise run release:next
```

Cutting a release locally (`pnpm exec nx release --skip-publish`, then push
the commit and tags) still works and produces the same result; CI simply
finds the tags already at `HEAD` and publishes them.

## What CI does

`.github/workflows/ci.yml` is the one pipeline for the repo. Its `check` job
runs `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm check`, and
`pnpm test` on pushes to `master`/`develop`, on pull requests, and on manual
dispatch.

On `master` only, the same workflow's `publish` job then:

1. Cuts the release with `nx release --skip-publish` (conventional-commits
   bumps since each package's last tag) and pushes the resulting release
   commit and `<project>-v<version>` tags back to `master`. This push-back
   does not trigger a second run; publishing continues in the same job.
   Re-running the job on the release commit cuts nothing new and still
   publishes its tags.
2. Publishes the projects tagged at `HEAD` — and only those — with
   `nx release publish`, which is idempotent (already-published versions are
   skipped) and invokes `pnpm publish` for this pnpm workspace. Each
   package's `prepublishOnly` runs `vp pack`; `publishConfig` already sets
   `access: public` and `provenance: true`.
3. Creates the matching GitHub Release for each tag from the package's
   changelog entry.

Publication uses **npm trusted publishing (OIDC)**: the job requests a GitHub
OIDC token (`id-token: write`) and pnpm exchanges it for a short-lived npm
token. There is no `NPM_TOKEN` secret, and no `registry-url` on `setup-node`
(an empty `NODE_AUTH_TOKEN` would make pnpm skip the OIDC exchange).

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
| Cut a patch for one package | `pnpm exec nx release --skip-publish --projects=effect-coda`                     |
| Cut a feature release       | Merge a `feat:` commit for that package (still a patch bump while pre-major)     |
| Cut a breaking release      | Merge a commit with `BREAKING CHANGE:` / `feat!:` (a minor bump while pre-major) |
| Force a version             | `pnpm exec nx release version <specifier>` (e.g. `major` to graduate to `1.0.0`) |
| Release no version          | Use `chore:`, `ci:`, `test:`, etc.                                               |
| Preview the next release    | `pnpm exec nx release --dry-run` (also `mise run release:next`)                  |

Only an explicit specifier can cross `1.0.0`. Do not tag releases by hand
outside a migration: a hand-made tag desynchronises the ledger from
`package.json` and the changelogs.

## Configuration files

| File                       | Purpose                                                     |
| -------------------------- | ----------------------------------------------------------- |
| `nx.json`                  | Release projects, bump mapping, tag pattern, changelog mode |
| `packages/*/package.json`  | `"nx": { "name": … }` project names; version fields         |
| `.github/workflows/ci.yml` | Check/test, then publish tagged projects on `master`        |

## Related

- [Conventional Commits specification](https://www.conventionalcommits.org)
- [Nx Release docs](https://nx.dev/docs/features/manage-releases)
- [npm trusted publishing](https://docs.npmjs.com/trusted-publishers)
