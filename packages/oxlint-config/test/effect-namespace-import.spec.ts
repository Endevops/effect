import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

describe('endevops/effect-namespace-import', () => {
  runRule('effect-namespace-import', {
    valid: [
      {
        name: 'allows namespace imports from concrete modules, including aliases',
        code: `
      import * as Schema from 'effect/Schema';
      import type * as SchemaAST from 'effect/SchemaAST';
      import * as Str from 'effect/String';
      import * as NodeRuntime from '@effect/platform-node/NodeRuntime';
    `,
      },
      {
        name: 'allows non-module Effect tooling packages',
        code: `
      import { describe, expect, it } from '@effect/vitest';
      import { style } from '@effect/tsgo/oxlint-presets';
    `,
      },
      { name: 'ignores unrelated packages', code: `import { Effect } from 'effect-other';\n` },
    ],
    invalid: [
      {
        name: 'reports a named import from the effect root barrel and fixes it',
        code: `import { Effect } from 'effect';\n`,
        errors: 1,
        output: `import * as Effect from 'effect/Effect';\n`,
      },
      {
        name: 'reports multiple named imports from the root barrel and splits them',
        code: `import { Effect, Schema } from 'effect';\n`,
        errors: 2,
        output: `import * as Effect from 'effect/Effect';\nimport * as Schema from 'effect/Schema';\n`,
      },
      {
        name: 'preserves an alias when fixing',
        code: `import { Array as Arr } from 'effect';\n`,
        errors: 1,
        output: `import * as Arr from 'effect/Array';\n`,
      },
      {
        name: 'reports a type-only named import and fixes the namespace type import',
        code: `import type { SchemaAST } from 'effect';\n`,
        errors: 1,
        output: `import type * as SchemaAST from 'effect/SchemaAST';\n`,
      },
      {
        name: 'reports a mixed type and value import and splits it',
        code: `import { type SchemaAST, Schema } from 'effect';\n`,
        errors: [
          { message: /Use `import type \* as SchemaAST from 'effect\/SchemaAST'`/u },
          { message: /Use `import \* as Schema from 'effect\/Schema'`/u },
        ],
        output: `import type * as SchemaAST from 'effect/SchemaAST';\nimport * as Schema from 'effect/Schema';\n`,
      },
      {
        name: 'reports a named import from an effect subpath barrel',
        code: `import { Base64 } from 'effect/encoding';\n`,
        errors: 1,
        output: `import * as Base64 from 'effect/encoding/Base64';\n`,
      },
      {
        name: 'reports a named import from an @effect/* barrel',
        code: `import { NodeServices } from '@effect/platform-node';\n`,
        errors: 1,
        output: `import * as NodeServices from '@effect/platform-node/NodeServices';\n`,
      },
      {
        name: 'reports a root function re-export without guessing call sites',
        code: `import { pipe } from 'effect';\n`,
        errors: [{ message: /import \* as Function from 'effect\/Function'/u }],
      },
      {
        name: 'reports a named import from a concrete module',
        code: `import { pipe } from 'effect/Function';\n`,
        errors: [{ message: /import \* as Function from 'effect\/Function'/u }],
      },
      {
        name: 'reports a type import from a concrete module',
        code: `import type { AST } from 'effect/SchemaAST';\n`,
        errors: [{ message: /import type \* as SchemaAST from 'effect\/SchemaAST'/u }],
      },
      { name: 'reports a namespace import from a barrel', code: `import * as Effect from 'effect';\n`, errors: [{ message: /barrel 'effect'/u }] },
    ],
  });
});
