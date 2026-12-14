import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectFixed, expectReported as expectReportedWith, expectReportedCount } from './harness.ts';

const rule = 'effect-namespace-import';

describe('endevops/effect-namespace-import', () => {
  it('reports a named import from the effect root barrel and fixes it', () => {
    expectFixed(rule, `import { Effect } from 'effect';\n`, `import * as Effect from 'effect/Effect';`);
  });

  it('reports multiple named imports from the root barrel and splits them', () => {
    expectFixed(
      rule,
      `import { Effect, Schema } from 'effect';\n`,
      `import * as Effect from 'effect/Effect';\nimport * as Schema from 'effect/Schema';`
    );
    expectReportedCount(rule, `import { Effect, Schema } from 'effect';\n`, 2);
  });

  it('preserves an alias when fixing', () => {
    expectFixed(rule, `import { Array as Arr } from 'effect';\n`, `import * as Arr from 'effect/Array';`);
  });

  it('reports a type-only named import and fixes the namespace type import', () => {
    expectFixed(rule, `import type { SchemaAST } from 'effect';\n`, `import type * as SchemaAST from 'effect/SchemaAST';`);
  });

  it('reports a mixed type and value import and splits it', () => {
    expectFixed(
      rule,
      `import { type SchemaAST, Schema } from 'effect';\n`,
      `import type * as SchemaAST from 'effect/SchemaAST';\nimport * as Schema from 'effect/Schema';`
    );
  });

  it('reports a named import from an effect subpath barrel', () => {
    expectFixed(rule, `import { Base64 } from 'effect/encoding';\n`, `import * as Base64 from 'effect/encoding/Base64';`);
  });

  it('reports a named import from an @effect/* barrel', () => {
    expectFixed(
      rule,
      `import { NodeServices } from '@effect/platform-node';\n`,
      `import * as NodeServices from '@effect/platform-node/NodeServices';`
    );
  });

  it('reports a root function re-export without guessing call sites', () => {
    expectReportedWith(rule, `import { pipe } from 'effect';\n`, /import \* as Function from 'effect\/Function'/u);
  });

  it('reports a named import from a concrete module', () => {
    expectReportedWith(rule, `import { pipe } from 'effect/Function';\n`, /import \* as Function from 'effect\/Function'/u);
    expectReportedWith(rule, `import type { AST } from 'effect/SchemaAST';\n`, /import type \* as SchemaAST from 'effect\/SchemaAST'/u);
  });

  it('reports a namespace import from a barrel', () => {
    expectReportedWith(rule, `import * as Effect from 'effect';\n`, /barrel 'effect'/u);
  });

  it('allows namespace imports from concrete modules, including aliases', () => {
    expectCleanWith(
      rule,
      `
      import * as Schema from 'effect/Schema';
      import type * as SchemaAST from 'effect/SchemaAST';
      import * as Str from 'effect/String';
      import * as NodeRuntime from '@effect/platform-node/NodeRuntime';
    `
    );
  });

  it('allows non-module Effect tooling packages', () => {
    expectCleanWith(
      rule,
      `
      import { describe, expect, it } from '@effect/vitest';
      import { style } from '@effect/tsgo/oxlint-presets';
    `
    );
  });

  it('ignores unrelated packages', () => {
    expectCleanWith(rule, `import { Effect } from 'effect-other';\n`);
  });
});
