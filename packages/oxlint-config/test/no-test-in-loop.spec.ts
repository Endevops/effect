import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith, expectReportedCount } from './harness.ts';

const rule = 'no-test-in-loop';
const filename = 'fixture.test.ts';
const expectClean = (source: string) => expectCleanWith(rule, source, filename);
const expectReported = (source: string, expected: RegExp) => expectReportedWith(rule, source, expected, filename);

describe('endevops/no-test-in-loop', () => {
  it('allows it.each and it.effect.each', () => {
    expectClean(`
      import { it } from '@effect/vitest';

      it.each([1, 2])('handles %s', value => {});
      it.effect.each([1, 2])('handles %s', value => Effect.succeed(value));
    `);
  });

  it('allows loops inside a test body', () => {
    expectClean(`
      import { it } from '@effect/vitest';

      it('checks every value', () => {
        for (const value of [1, 2]) {
          if (value < 0) throw new Error('negative');
        }
      });
    `);
  });

  it('ignores node:test files, which have no .each', () => {
    expectClean(`
      import { test } from 'node:test';

      for (const value of [1, 2]) {
        test(\`handles \${value}\`, () => {});
      }
    `);
  });

  it('reports it inside a for...of loop', () => {
    expectReported(
      `
        import { it } from '@effect/vitest';

        for (const value of [1, 2]) {
          it(\`handles \${value}\`, () => {});
        }
      `,
      /Use it\.each\(cases\)/u
    );
  });

  it('reports it.effect inside a for loop nested in describe', () => {
    expectReported(
      `
        import { describe, it } from '@effect/vitest';

        describe('cases', () => {
          for (let index = 0; index < 2; index++) {
            it.effect(\`handles \${index}\`, () => Effect.void);
          }
        });
      `,
      /Use it\.effect\.each\(cases\)/u
    );
  });

  it('reports a describe inside a loop once, not the tests inside it', () => {
    expectReportedCount(
      rule,
      `
        import { describe, it } from 'vitest';

        for (const bundle of ['a.js', 'b.js']) {
          describe(bundle, () => {
            it('first', () => {});
            it('second', () => {});
          });
        }
      `,
      1,
      filename
    );
  });

  it('ignores non-test files', () => {
    expectCleanWith(
      rule,
      `
        const it = (_name: string) => {};
        for (const value of ['a']) it(value);
      `,
      'fixture.ts'
    );
  });
});
