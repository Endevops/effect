import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectFixed, expectReported as expectReportedWith } from './harness.ts';

const rule = 'module-doc-comment';

describe('endevops/module-doc-comment', () => {
  it('allows a module doc comment on the first line with a blank line after it', () => {
    expectCleanWith(
      rule,
      `/**
 * Module.
 */

import * as Effect from 'effect/Effect';
`
    );
  });

  it('allows a module doc comment after a shebang with a blank line after it', () => {
    expectCleanWith(
      rule,
      `#!/usr/bin/env node
/**
 * Module.
 */

import * as Effect from 'effect/Effect';
`
    );
  });

  it('allows JSDoc below the imports', () => {
    expectCleanWith(
      rule,
      `import * as Effect from 'effect/Effect';

/**
 * An exported program.
 */
export const program = Effect.succeed(1);
`
    );
  });

  it('ignores a file without imports', () => {
    expectCleanWith(
      rule,
      `/**
 * Module.
 */
export const value = 1;
`
    );
  });

  it('reports a module doc comment without a blank line after it and fixes it', () => {
    expectFixed(
      rule,
      `/**
 * Module.
 */
import * as Effect from 'effect/Effect';
`,
      `/**
 * Module.
 */

import * as Effect from 'effect/Effect';`
    );
  });

  it('reports a module doc comment above an import but not on the first line and moves it', () => {
    expectFixed(
      rule,
      `import type * as Schema from 'effect/Schema';

/**
 * Module.
 */
import * as Effect from 'effect/Effect';
`,
      `/**
 * Module.
 */

import type * as Schema from 'effect/Schema';`
    );
  });

  it('reports a module doc comment after a shebang and a blank line and moves it up', () => {
    expectFixed(
      rule,
      `#!/usr/bin/env node

/**
 * Module.
 */
import * as Effect from 'effect/Effect';
`,
      `#!/usr/bin/env node
/**
 * Module.
 */

import * as Effect from 'effect/Effect';`
    );
  });

  it('reports a leading blank line before the module doc comment', () => {
    expectFixed(
      rule,
      `
/**
 * Module.
 */

import * as Effect from 'effect/Effect';
`,
      `/**\n * Module.\n */\n\nimport * as Effect from 'effect/Effect';`
    );
  });

  it('reports a module doc comment between imports and moves it to the top', () => {
    expectReportedWith(
      rule,
      `import type * as Schema from 'effect/Schema';
/**
 * Module.
 */
import * as Effect from 'effect/Effect';
`,
      /first line/u
    );
  });
});
