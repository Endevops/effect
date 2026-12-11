# @endevops/oxlint-config

Shared Oxlint configuration and JS-plugin rules for Endevops Effect packages.

Extracted from Invoicify's lint setup: the rules that apply to an Effect
library, without the React, TanStack, Paraglide and analytics rules that belong
to that application.

## Usage

`recommended` and `strict` are the same full rule set, reported at `warn` and
`error` respectively. Extend the one that matches how you want the rules to
land:

```ts
import { recommended } from '@endevops/oxlint-config';
import { defineConfig } from 'vite-plus';

export default defineConfig({ lint: { extends: [recommended] } });
```

```ts
import { strict } from '@endevops/oxlint-config';

export default defineConfig({ lint: { extends: [strict] } });
```

`endevops` is the curated preset this repository uses: the same rules with their
own levels, plus the full `@effect/tsgo` preset chain. It can also be used
directly:

```ts
import { endevops } from '@endevops/oxlint-config';

export default defineConfig({ lint: endevops });
```

The package exports two entry points:

- `@endevops/oxlint-config` — `recommended`, `strict` and `endevops`.
- `@endevops/oxlint-config/plugin` — the `endevops/*` Oxlint JS plugin that each
  config registers.

All three extend `@effect/tsgo`'s presets; `recommended` and `strict` use
`recommended` + `style` + `effectNative` and `strict` + `style` + `effectNative`
respectively.

## Rules

Effect-native rules, ported from `@invoicify/oxlint-plugin` (including
`prefer-effect-pipe` from the unmerged `feature/flowin-migration` branch):

| Rule                                          | Purpose                                                             |
| --------------------------------------------- | ------------------------------------------------------------------- |
| `endevops/no-em-dash-copy`                    | No em dashes in strings and JSX text.                               |
| `endevops/no-inline-schema-compile`           | Hoist `Schema.decode*`/`encode*` compilers out of function bodies.  |
| `endevops/no-pii-in-effect-annotations`       | Warn when `Effect.annotate*` attaches likely personal data.         |
| `endevops/no-pii-in-effect-log`               | Warn when `Effect.log*` writes likely personal data.                |
| `endevops/no-real-time-wait-in-tests`         | Tests await events or drive `TestClock`, never wall-clock sleeps.   |
| `endevops/no-reexport-imported`               | Do not re-export a name the same file imports.                      |
| `endevops/no-tacit-effect-combinator`         | Pass an arrow function to `Effect.map` and friends.                 |
| `endevops/no-tag-assertion`                   | Assert tags with `Predicate.isTagged`, not `_tag` matchers.         |
| `endevops/no-test-in-loop`                    | Use `.each` instead of a loop around tests.                         |
| `endevops/no-test-timeout-or-unreasoned-skip` | No per-test timeouts/retries; skips need a quarantine issue.        |
| `endevops/no-unnecessary-helper`              | Inline single-use forwarding helpers.                               |
| `endevops/prefer-effect-pipe`                 | Flatten nested Effect module calls into `.pipe()` chains.           |
| `endevops/prefer-option`                      | Return/take `Option<T>` instead of `T \| null` or `T \| undefined`. |
| `endevops/prefer-predicate-is-tagged`         | Hoist `Predicate.isTagged` instead of comparing `_tag`.             |
| `endevops/require-suppression-reason`         | Every suppression says why.                                         |

`prefer-effect-pipe` carries a pinned table of pipeable Effect functions
(`src/rules/effect-pipeable-functions.ts`). Re-read `effect`'s declarations on
an upgrade; the table does not update itself.
