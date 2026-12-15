import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

describe('endevops/module-doc-comment', () => {
  runRule('module-doc-comment', {
    valid: [
      {
        name: 'allows a module doc comment on the first line with a blank line after it',
        code: `/**
 * Module.
 */

import * as Effect from 'effect/Effect';
`,
      },
      {
        name: 'allows a module doc comment after a shebang with a blank line after it',
        code: `#!/usr/bin/env node
/**
 * Module.
 */

import * as Effect from 'effect/Effect';
`,
      },
      {
        name: 'allows JSDoc below the imports',
        code: `import * as Effect from 'effect/Effect';

/**
 * An exported program.
 */
export const program = Effect.succeed(1);
`,
      },
      {
        name: 'ignores a file without imports',
        code: `/**
 * Module.
 */
export const value = 1;
`,
      },
    ],
    invalid: [
      {
        name: 'reports a module doc comment without a blank line after it and fixes it',
        code: `/**
 * Module.
 */
import * as Effect from 'effect/Effect';
`,
        errors: 1,
        output: `/**
 * Module.
 */

import * as Effect from 'effect/Effect';
`,
      },
      {
        name: 'reports a module doc comment above an import but not on the first line and moves it',
        code: `import type * as Schema from 'effect/Schema';

/**
 * Module.
 */
import * as Effect from 'effect/Effect';
`,
        errors: 1,
        output: `/**
 * Module.
 */

import type * as Schema from 'effect/Schema';

import * as Effect from 'effect/Effect';
`,
      },
      {
        name: 'reports a module doc comment after a shebang and a blank line and moves it up',
        code: `#!/usr/bin/env node

/**
 * Module.
 */
import * as Effect from 'effect/Effect';
`,
        errors: 1,
        output: `#!/usr/bin/env node
/**
 * Module.
 */

import * as Effect from 'effect/Effect';
`,
      },
      {
        name: 'reports a leading blank line before the module doc comment',
        code: `
/**
 * Module.
 */
import * as Effect from 'effect/Effect';
`,
        errors: 1,
        output: `/**
 * Module.
 */

import * as Effect from 'effect/Effect';
`,
      },
      {
        name: 'reports a module doc comment between imports and moves it to the top',
        code: `import type * as Schema from 'effect/Schema';
/**
 * Module.
 */
import * as Effect from 'effect/Effect';
`,
        errors: [{ message: /first line/u }],
        output: `/**
 * Module.
 */

import type * as Schema from 'effect/Schema';
import * as Effect from 'effect/Effect';
`,
      },
    ],
  });
});
