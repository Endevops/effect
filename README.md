# Endevops Effect

Monorepo for the Endevops [Effect](https://effect.website) packages. Every
library shares one pnpm workspace, one TypeScript and Vite+ toolchain, and one
CI pipeline.

| Package                                                  | Name                         | What it is                                                                |
| -------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------- |
| [`packages/effect-coda`](packages/effect-coda)           | `@endevops/effect-coda`      | CODA parser for Belgian bank statement files, decoded through one Schema. |
| [`packages/effect-flowin`](packages/effect-flowin)       | `@endevops/effect-flowin`    | Typed SDK for the Wolters Kluwer Flowin e-invoicing API.                  |
| [`packages/effect-xml-codec`](packages/effect-xml-codec) | `@endevops/effect-codec-xml` | Round-trip Effect Schema codec for XML, with entity and name validators.  |
| [`packages/effect-iban`](packages/effect-iban)           | `@endevops/effect-iban`      | IBAN, BBAN and BIC validation, extraction, composition and formatting.    |
| [`packages/effect-vcard`](packages/effect-vcard)         | `@endevops/effect-vcard`     | vCard codec: decodes 2.1, 3.0 and 4.0 content into a typed contact.       |
| [`packages/oxlint-config`](packages/oxlint-config)       | `@endevops/oxlint-config`    | Shared Oxlint preset and Effect-native rules.                             |
| [`packages/peppol-schema`](packages/peppol-schema)       | `@endevops/peppol-schema`    | PEPPOL BIS Billing 3.0 Schema models for Invoice and Credit Note XML.     |
| [`packages/benchmarks`](packages/benchmarks)             | `@endevops/benchmarks`       | Private. Vitest benchmarks against `@endevops/effect-codec-xml` only.     |

Current versions are not listed here: each package's `<project>-v<version>` git
tag is the version ledger, mirrored in its `package.json`. See
[`docs/versioning.md`](docs/versioning.md).

## Getting started

```sh
mise install          # node + pnpm at the versions in mise.toml
pnpm install          # installs every workspace package
pnpm build            # builds every package with `vp pack`
pnpm test             # runs every test suite
pnpm lint             # oxlint across the workspace
```

`pnpm bench` runs the benchmark project. `pnpm typecheck` type-checks each
package under its own tsconfig.

## Layout

- `packages/*` — the publishable libraries and the private benchmark project.
- `vite.config.ts` — the single lint, format, staged and test configuration for
  the whole workspace. Package-level `vite.config.ts` files hold only `pack`
  settings.
- `tsconfig.shared.json` — compiler options every package extends.
- `pnpm-workspace.yaml` — workspace globs, the dependency `catalog`, and the
  shared pnpm settings.
- `nx.json` — Nx Release configuration for independent versioning per package.
  Tags are `<project>-v<version>`; releases are cut locally with `nx release`
  (see [`docs/versioning.md`](docs/versioning.md)).
- `AGENTS.md` — conventions for agents and humans working in this repo.

Each package keeps its own `README.md`, `LICENSE`, and (where the original repo
had one) `AGENTS.md` with package-specific guidance.

## History

The packages were imported from `Endevops/effect-coda`, `Endevops/effect-flowin`
and `Endevops/effect-xml` with their full commit history, via subtree imports
under `_import/` and a single path-move commit. `git log --follow` reaches back
across that boundary. `effect-iban` was imported from its working tree, because
that repository had no commits yet, so its history starts at the import. Those
repositories stay on disk and on GitHub; this repo is the new home.
