# @endevops/oxlint-config

Shared Oxlint configuration and JS-plugin rules for Endevops Effect packages.

Extracted from Invoicify's lint setup: the rules that apply to an Effect
library, without the React, TanStack, Paraglide and analytics rules that belong
to that application.

## Usage

The package configures only its own `endevops/*` rules. Compose it with the base
presets the project already uses:

```ts
import { recommended as effectRecommended, style, effectNative } from '@effect/tsgo/oxlint-presets';
import { recommended } from '@endevops/oxlint-config';
import { defineConfig } from 'vite-plus';

export default defineConfig({ lint: { extends: [effectRecommended, style, effectNative, recommended] } });
```

`recommended` reports every `endevops/*` rule as a warning; `strict` reports the
same rules as errors:

```ts
import { strict } from '@endevops/oxlint-config';
```

The package exports two entry points:

- `@endevops/oxlint-config` — `recommended` and `strict`, which set only this
  package's rules and register its plugin.
- `@endevops/oxlint-config/plugin` — the `endevops/*` Oxlint JS plugin.

## Rules

Effect-native rules, ported from `@invoicify/oxlint-plugin` (including
`prefer-effect-pipe` from the unmerged `feature/flowin-migration` branch):

| Rule                                          | Purpose                                                                    |
| --------------------------------------------- | -------------------------------------------------------------------------- |
| `endevops/effect-namespace-import`            | Import Effect packages as namespaces from concrete modules, never barrels. |
| `endevops/module-doc-comment`                 | Put a module's JSDoc first (after any shebang) with a blank line after it. |
| `endevops/no-em-dash-copy`                    | No em dashes in strings and JSX text.                                      |
| `endevops/no-inline-schema-compile`           | Hoist `Schema.decode*`/`encode*` compilers out of function bodies.         |
| `endevops/no-pii-in-effect-annotations`       | Warn when `Effect.annotate*` attaches likely personal data.                |
| `endevops/no-pii-in-effect-log`               | Warn when `Effect.log*` writes likely personal data.                       |
| `endevops/no-real-time-wait-in-tests`         | Tests await events or drive `TestClock`, never wall-clock sleeps.          |
| `endevops/no-reexport-imported`               | Do not re-export a name the same file imports.                             |
| `endevops/no-tacit-effect-combinator`         | Pass an arrow function to `Effect.map` and friends.                        |
| `endevops/no-tag-assertion`                   | Assert tags with `Predicate.isTagged`, not `_tag` matchers.                |
| `endevops/no-test-in-loop`                    | Use `.each` instead of a loop around tests.                                |
| `endevops/no-test-timeout-or-unreasoned-skip` | No per-test timeouts/retries; skips need a quarantine issue.               |
| `endevops/no-unnecessary-helper`              | Inline single-use forwarding helpers.                                      |
| `endevops/prefer-effect-pipe`                 | Flatten nested Effect module calls into `.pipe()` chains.                  |
| `endevops/prefer-option`                      | Return/take `Option<T>` instead of `T \| null` or `T \| undefined`.        |
| `endevops/prefer-predicate-is-tagged`         | Hoist `Predicate.isTagged` instead of comparing `_tag`.                    |
| `endevops/require-suppression-reason`         | Every suppression says why.                                                |

`prefer-effect-pipe` resolves modules from `effect`, `effect/cli` and
`@effect/platform-node` import specifiers, and carries a hand-maintained table
of pipeable modules and functions (`src/rules/effect-pipeable-functions.ts`).
The table is pinned to the installed `effect` version: on an upgrade, re-read
the affected `dist/*.d.ts` declarations and add the new module, function or
dual overload yourself, or the rule silently misses it.
