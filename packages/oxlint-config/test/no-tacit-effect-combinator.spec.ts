import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectFixed, expectReported as expectReportedWith } from './harness.ts';

const rule = 'no-tacit-effect-combinator';

const module = "import { Effect } from 'effect';\n";

describe('endevops/no-tacit-effect-combinator', () => {
  it('allows an arrow function as the callback', () => {
    expectCleanWith(
      rule,
      `${module}
      export const program = Effect.succeed(1).pipe(
        Effect.map(value => decode(value)),
        Effect.flatMap(value => decode(value)),
        Effect.tapError(error => report(error)),
      );
    `
    );
  });

  it('allows a call expression as the callback', () => {
    expectCleanWith(
      rule,
      `${module}
      export const program = Effect.map(decodeOptions(options));
    `
    );
  });

  it('allows a function passed outside the callback position', () => {
    expectCleanWith(
      rule,
      `${module}
      export const program = Effect.forEach(rows, decodeRow);
      export const other = Effect.catchTag('Tag', handle);
    `
    );
  });

  it('allows another object named map', () => {
    expectCleanWith(
      rule,
      `
      import { Effect } from 'somewhere-else';
      import { Array } from 'effect';

      export const a = Effect.map(decode);
      export const b = Array.map(decode);
    `
    );
  });

  it('reports a bare function reference', () => {
    expectReportedWith(
      rule,
      `${module}
      export const program = Effect.flatMap(decodeAdminPeppolMessageStatusDistribution);
    `,
      /Effect\.flatMap\(a => fn\(a\)\)/u
    );
  });

  it('reports a dot access', () => {
    expectReportedWith(
      rule,
      `${module}
      export const program = Effect.map(DateTime.toDateUtc);
    `,
      /Effect\.map\(a => fn\(a\)\)|bare function reference/u
    );
  });

  it('reports inside a pipe', () => {
    expectReportedWith(
      rule,
      `${module}
      export const program = Effect.succeed(1).pipe(Effect.map(decode));
    `,
      /bare function reference/u
    );
  });

  it('reports an aliased import and a namespace import', () => {
    expectReportedWith(
      rule,
      `
      import { Effect as E } from 'effect';
      export const program = E.flatMap(decode);
    `,
      /Effect\.flatMap/u
    );
    expectReportedWith(
      rule,
      `
      import * as Effect from 'effect';
      export const program = Effect.flatMap(decode);
    `,
      /Effect\.flatMap/u
    );
  });

  it('wraps the reference in an arrow fix', () => {
    expectFixed(
      rule,
      `${module}
      export const program = Effect.flatMap(decodeThing);
    `,
      'Effect.flatMap(a => decodeThing(a))'
    );
    expectFixed(
      rule,
      `${module}
      export const program = Effect.map(DateTime.toDateUtc);
    `,
      'Effect.map(a => DateTime.toDateUtc(a))'
    );
  });
});
