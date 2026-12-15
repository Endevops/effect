import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

describe('endevops/no-inline-schema-compile', () => {
  runRule('no-inline-schema-compile', {
    valid: [
      {
        name: 'allows schema compilers hoisted to module scope',
        code: `
      import { Schema } from 'effect';

      const User = Schema.Struct({ name: Schema.String });
      const decodeUser = Schema.decodeUnknownEffect(User);

      export const parseUser = (input: unknown) => decodeUser(input);
    `,
      },
      {
        name: 'allows factory helpers that return a precompiled decoder',
        code: `
      import { Schema } from 'effect';

      export const makeParser = <A, I>(schema: Schema.Codec<A, I>) => {
        const decode = Schema.decodeUnknownEffect(schema);
        return (input: unknown) => decode(input);
      };
    `,
      },
      {
        name: 'allows schema construction helpers that use encode transformations',
        code: `
      import { Schema } from 'effect';

      export const makePrettyJson = <S extends Schema.Top>(schema: S) =>
        Schema.fromJsonString(schema).pipe(
          Schema.encode({
            decode: Schema.String,
            encode: Schema.String,
          }),
        );
    `,
      },
      {
        name: 'allows dynamic schema parameters that cannot be hoisted to module scope',
        code: `
      import { Schema } from 'effect';

      export const parseWith = <A, I>(schema: Schema.Codec<A, I>, input: unknown) =>
        Schema.decodeUnknownEffect(schema)(input);
    `,
      },
      {
        name: 'allows a local object named `Schema`',
        code: `
      const Schema = { decodeUnknownEffect: (schema: unknown) => (input: unknown) => ({ schema, input }) };

      export const parseUser = (input: unknown) => Schema.decodeUnknownEffect('User')(input);
    `,
      },
      {
        name: 'allows a parameter shadowing the import',
        code: `
      import { Schema } from 'effect';

      export const parseWith = (Schema: { decodeUnknownEffect: (schema: unknown) => (input: unknown) => unknown }, input: unknown) =>
        Schema.decodeUnknownEffect('User')(input);
    `,
      },
      {
        name: 'allows a same-named import from another module',
        code: `
      import { Schema } from '#/schema';

      export const parseUser = (input: unknown) => Schema.decodeUnknownEffect('User')(input);
    `,
      },
      {
        name: 'allows schema compilers hoisted to module scope with a namespace import',
        code: `
      import * as Schema from 'effect/Schema';

      const User = Schema.Struct({ name: Schema.String });
      const decodeUser = Schema.decodeUnknownEffect(User);

      export const parseUser = (input: unknown) => decodeUser(input);
    `,
      },
    ],
    invalid: [
      {
        name: 'reports schema compilers inside function bodies',
        code: `
      import { Schema } from 'effect';

      const User = Schema.Struct({ name: Schema.String });

      export const parseUser = (input: unknown) => Schema.decodeUnknownEffect(User)(input);
    `,
        errors: [{ message: /Hoist Schema\.decodeUnknownEffect/u }],
      },
      {
        name: 'reports inline schema literals as high confidence findings',
        code: `
      import { Schema } from 'effect';

      export const parseUser = (input: unknown) =>
        Schema.decodeUnknownEffect(Schema.Struct({ name: Schema.String }))(input);
    `,
        errors: [{ message: /inline schema literal and the compiled function/u }],
      },
      {
        name: 'reports a compiler reached through a computed string key',
        code: `
      import { Schema } from 'effect';

      const User = Schema.Struct({ name: Schema.String });

      export const parseUser = (input: unknown) => Schema['decodeUnknownSync'](User)(input);
    `,
        errors: [{ message: /Hoist Schema\.decodeUnknownSync/u }],
      },
      {
        name: 'reports a compiler reached through an aliased import',
        code: `
      import { Schema as S } from 'effect';

      const User = S.Struct({ name: S.String });

      export const parseUser = (input: unknown) => S.decodeUnknownEffect(User)(input);
    `,
        errors: [{ message: /Hoist Schema\.decodeUnknownEffect/u }],
      },
      {
        name: 'reports a compiler reached through a namespace import from effect/Schema',
        code: `
      import * as Schema from 'effect/Schema';

      const User = Schema.Struct({ name: Schema.String });

      export const parseUser = (input: unknown) => Schema.decodeUnknownEffect(User)(input);
    `,
        errors: [{ message: /Hoist Schema\.decodeUnknownEffect/u }],
      },
      {
        name: 'reports a compiler reached through an aliased namespace import from effect/Schema',
        code: `
      import * as S from 'effect/Schema';

      const User = S.Struct({ name: S.String });

      export const parseUser = (input: unknown) => S.decodeUnknownEffect(User)(input);
    `,
        errors: [{ message: /Hoist Schema\.decodeUnknownEffect/u }],
      },
    ],
  });
});
