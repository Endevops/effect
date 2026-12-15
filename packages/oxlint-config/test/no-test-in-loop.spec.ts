import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

const filename = 'fixture.test.ts';

describe('endevops/no-test-in-loop', () => {
  runRule('no-test-in-loop', {
    valid: [
      {
        name: 'allows it.each and it.effect.each',
        filename,
        code: `
      import { it } from '@effect/vitest';

      it.each([1, 2])('handles %s', value => {});
      it.effect.each([1, 2])('handles %s', value => Effect.succeed(value));
    `,
      },
      {
        name: 'allows loops inside a test body',
        filename,
        code: `
      import { it } from '@effect/vitest';

      it('checks every value', () => {
        for (const value of [1, 2]) {
          if (value < 0) throw new Error('negative');
        }
      });
    `,
      },
      {
        name: 'ignores node:test files, which have no .each',
        filename,
        code: `
      import { test } from 'node:test';

      for (const value of [1, 2]) {
        test(\`handles \${value}\`, () => {});
      }
    `,
      },
      {
        name: 'ignores non-test files',
        filename: 'fixture.ts',
        code: `
        const it = (_name: string) => {};
        for (const value of ['a']) it(value);
      `,
      },
    ],
    invalid: [
      {
        name: 'reports it inside a for...of loop',
        filename,
        code: `
        import { it } from '@effect/vitest';

        for (const value of [1, 2]) {
          it(\`handles \${value}\`, () => {});
        }
      `,
        errors: [{ message: /Use it\.each\(cases\)/u }],
      },
      {
        name: 'reports it.effect inside a for loop nested in describe',
        filename,
        code: `
        import { describe, it } from '@effect/vitest';

        describe('cases', () => {
          for (let index = 0; index < 2; index++) {
            it.effect(\`handles \${index}\`, () => Effect.void);
          }
        });
      `,
        errors: [{ message: /Use it\.effect\.each\(cases\)/u }],
      },
      {
        name: 'reports a describe inside a loop once, not the tests inside it',
        filename,
        code: `
        import { describe, it } from 'vitest';

        for (const bundle of ['a.js', 'b.js']) {
          describe(bundle, () => {
            it('first', () => {});
            it('second', () => {});
          });
        }
      `,
        errors: 1,
      },
    ],
  });
});
