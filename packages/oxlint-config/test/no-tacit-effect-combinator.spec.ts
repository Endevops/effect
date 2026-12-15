import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

const module = "import { Effect } from 'effect';\n";

describe('endevops/no-tacit-effect-combinator', () => {
  runRule('no-tacit-effect-combinator', {
    valid: [
      {
        name: 'allows an arrow function as the callback',
        code: `${module}
      export const program = Effect.succeed(1).pipe(
        Effect.map(value => decode(value)),
        Effect.flatMap(value => decode(value)),
        Effect.tapError(error => report(error)),
      );
    `,
      },
      {
        name: 'allows a call expression as the callback',
        code: `${module}
      export const program = Effect.map(decodeOptions(options));
    `,
      },
      {
        name: 'allows a function passed outside the callback position',
        code: `${module}
      export const program = Effect.forEach(rows, decodeRow);
      export const other = Effect.catchTag('Tag', handle);
    `,
      },
      {
        name: 'allows another object named map',
        code: `
      import { Effect } from 'somewhere-else';
      import { Array } from 'effect';

      export const a = Effect.map(decode);
      export const b = Array.map(decode);
    `,
      },
    ],
    invalid: [
      {
        name: 'reports and wraps a bare function reference',
        code: `${module}
      export const program = Effect.flatMap(decodeAdminPeppolMessageStatusDistribution);
    `,
        errors: [{ message: /Effect\.flatMap\(a => fn\(a\)\)/u }],
        output: `${module}
      export const program = Effect.flatMap(a => decodeAdminPeppolMessageStatusDistribution(a));
    `,
      },
      {
        name: 'reports and wraps a dot access',
        code: `${module}
      export const program = Effect.map(DateTime.toDateUtc);
    `,
        errors: [{ message: /Effect\.map\(a => fn\(a\)\)|bare function reference/u }],
        output: `${module}
      export const program = Effect.map(a => DateTime.toDateUtc(a));
    `,
      },
      {
        name: 'reports inside a pipe',
        code: `${module}
      export const program = Effect.succeed(1).pipe(Effect.map(decode));
    `,
        errors: [{ message: /bare function reference/u }],
        output: `${module}
      export const program = Effect.succeed(1).pipe(Effect.map(a => decode(a)));
    `,
      },
      {
        name: 'reports and wraps an aliased import',
        code: `
      import { Effect as E } from 'effect';
      export const program = E.flatMap(decode);
    `,
        errors: [{ message: /Effect\.flatMap/u }],
        output: `
      import { Effect as E } from 'effect';
      export const program = E.flatMap(a => decode(a));
    `,
      },
      {
        name: 'reports and wraps a namespace import',
        code: `
      import * as Effect from 'effect';
      export const program = Effect.flatMap(decode);
    `,
        errors: [{ message: /Effect\.flatMap/u }],
        output: `
      import * as Effect from 'effect';
      export const program = Effect.flatMap(a => decode(a));
    `,
      },
      {
        name: 'wraps a bare function reference in an arrow fix',
        code: `${module}
      export const program = Effect.flatMap(decodeThing);
    `,
        errors: [{ message: /Effect\.flatMap\(a => fn\(a\)\)/u }],
        output: `${module}
      export const program = Effect.flatMap(a => decodeThing(a));
    `,
      },
    ],
  });
});
