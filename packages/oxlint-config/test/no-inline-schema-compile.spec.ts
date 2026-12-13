import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const rule = 'no-inline-schema-compile';

describe('endevops/no-inline-schema-compile', () => {
  it('allows schema compilers hoisted to module scope', () => {
    expectCleanWith(
      rule,
      `
      import { Schema } from 'effect';

      const User = Schema.Struct({ name: Schema.String });
      const decodeUser = Schema.decodeUnknownEffect(User);

      export const parseUser = (input: unknown) => decodeUser(input);
    `
    );
  });

  it('allows factory helpers that return a precompiled decoder', () => {
    expectCleanWith(
      rule,
      `
      import { Schema } from 'effect';

      export const makeParser = <A, I>(schema: Schema.Codec<A, I>) => {
        const decode = Schema.decodeUnknownEffect(schema);
        return (input: unknown) => decode(input);
      };
    `
    );
  });

  it('allows schema construction helpers that use encode transformations', () => {
    expectCleanWith(
      rule,
      `
      import { Schema } from 'effect';

      export const makePrettyJson = <S extends Schema.Top>(schema: S) =>
        Schema.fromJsonString(schema).pipe(
          Schema.encode({
            decode: Schema.String,
            encode: Schema.String,
          }),
        );
    `
    );
  });

  it('allows dynamic schema parameters that cannot be hoisted to module scope', () => {
    expectCleanWith(
      rule,
      `
      import { Schema } from 'effect';

      export const parseWith = <A, I>(schema: Schema.Codec<A, I>, input: unknown) =>
        Schema.decodeUnknownEffect(schema)(input);
    `
    );
  });

  it('reports schema compilers inside function bodies', () => {
    expectReportedWith(
      rule,
      `
      import { Schema } from 'effect';

      const User = Schema.Struct({ name: Schema.String });

      export const parseUser = (input: unknown) => Schema.decodeUnknownEffect(User)(input);
    `,
      /Hoist Schema\.decodeUnknownEffect/u
    );
  });

  it('reports inline schema literals as high confidence findings', () => {
    expectReportedWith(
      rule,
      `
      import { Schema } from 'effect';

      export const parseUser = (input: unknown) =>
        Schema.decodeUnknownEffect(Schema.Struct({ name: Schema.String }))(input);
    `,
      /inline schema literal and the compiled function/u
    );
  });

  it('reports a compiler reached through a computed string key', () => {
    expectReportedWith(
      rule,
      `
      import { Schema } from 'effect';

      const User = Schema.Struct({ name: Schema.String });

      export const parseUser = (input: unknown) => Schema['decodeUnknownSync'](User)(input);
    `,
      /Hoist Schema\.decodeUnknownSync/u
    );
  });

  it('reports a compiler reached through an aliased import', () => {
    expectReportedWith(
      rule,
      `
      import { Schema as S } from 'effect';

      const User = S.Struct({ name: S.String });

      export const parseUser = (input: unknown) => S.decodeUnknownEffect(User)(input);
    `,
      /Hoist Schema\.decodeUnknownEffect/u
    );
  });

  it('allows a local object named `Schema`', () => {
    expectCleanWith(
      rule,
      `
      const Schema = { decodeUnknownEffect: (schema: unknown) => (input: unknown) => ({ schema, input }) };

      export const parseUser = (input: unknown) => Schema.decodeUnknownEffect('User')(input);
    `
    );
  });

  it('allows a parameter shadowing the import', () => {
    expectCleanWith(
      rule,
      `
      import { Schema } from 'effect';

      export const parseWith = (Schema: { decodeUnknownEffect: (schema: unknown) => (input: unknown) => unknown }, input: unknown) =>
        Schema.decodeUnknownEffect('User')(input);
    `
    );
  });

  it('allows a same-named import from another module', () => {
    expectCleanWith(
      rule,
      `
      import { Schema } from '#/schema';

      export const parseUser = (input: unknown) => Schema.decodeUnknownEffect('User')(input);
    `
    );
  });
});
