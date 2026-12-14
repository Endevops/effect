import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectFixed, expectReported as expectReportedWith } from './harness.ts';

const rule = 'prefer-effect-pipe';

const module = "import { Array as Arr, Effect, Layer, Option, Schema } from 'effect';\n";

describe('endevops/prefer-effect-pipe', () => {
  it('allows a call already written as a pipe chain', () => {
    expectCleanWith(
      rule,
      `${module}
      export const run = (organization: Option.Option<{ id: string }>) => organization.pipe(Option.map(one => one.id), Option.getOrNull);
    `
    );
  });

  it('allows a subject passed to a function without the data-last form', () => {
    // `Schema.decodeEffect(schema, options)` builds a decoder; the schema is not its subject.
    expectCleanWith(
      rule,
      `${module}
      export const decode = Schema.decodeEffect(Schema.Array(Schema.String), { errors: 'all' });
    `
    );
  });

  it('allows the data-last form of a dual, which is already pipeable', () => {
    expectCleanWith(
      rule,
      `${module}
      export const layer = Layer.provide(Layer.mergeAll(Layer.empty, Layer.empty));
    `
    );
  });

  it('allows another object named Option', () => {
    expectCleanWith(
      rule,
      `
      import { Option } from 'somewhere-else';

      export const value = Option.getOrNull(Option.map(input, one => one.id));
    `
    );
  });

  it('reports a nested call', () => {
    expectReportedWith(
      rule,
      `${module}
      export const fifth = Option.getOrNull(Option.map(organization, one => one.id));
    `,
      /Option\.getOrNull.*Option\.map.*pipe/s
    );
  });

  it('hoists the subject out of the nest', () => {
    expectFixed(
      rule,
      `${module}
      export const decodeThird = Option.getOrNull(Option.map(organization, one => one.id));
    `,
      'organization.pipe(Option.map(one => one.id), Option.getOrNull);'
    );
  });

  it('keeps a call that has no data-last form as the head of the pipe', () => {
    expectFixed(
      rule,
      `${module}
      export const fifth = Schema.NullOr(Schema.Union([Schema.String, Schema.Number]));
    `,
      'Schema.Union([Schema.String, Schema.Number]).pipe(Schema.NullOr);'
    );
  });

  it('folds a three level nest into one chain', () => {
    expectFixed(
      rule,
      `${module}
      export const cancelAt = Schema.optional(Schema.NullOr(Schema.Union([Schema.Date, Schema.DateFromString])));
    `,
      'Schema.Union([Schema.Date, Schema.DateFromString]).pipe(Schema.NullOr, Schema.optional);'
    );
  });

  it('allows nesting on a module whose values are plain arrays', () => {
    // `effect/Array` functions take and return plain arrays, which carry no `.pipe` method.
    expectCleanWith(
      rule,
      `${module}
      export const joined = Arr.join(Arr.map(Arr.filter(rows, row => row.kept), row => row.name), ',');
    `
    );
  });

  it('joins the pipe the call already ends in', () => {
    expectFixed(
      rule,
      `${module}
      export const cancelAt = Schema.NullOr(Schema.Union([Schema.Date, Schema.DateFromString])).pipe(Schema.optional);
    `,
      'Schema.Union([Schema.Date, Schema.DateFromString]).pipe(Schema.NullOr, Schema.optional);'
    );
  });

  it('reports a nested cli Command call', () => {
    expectReportedWith(
      rule,
      `
      import * as Command from 'effect/cli/Command';

      export const cmd = Command.withDescription(Command.make('deploy'), 'Ship it');
    `,
      /Command\.withDescription.*Command\.make.*pipe/s
    );
  });

  it('resolves Command named from effect/cli', () => {
    expectFixed(
      rule,
      `
      import { Command } from 'effect/cli';

      export const cmd = Command.withDescription(Command.make('deploy'), 'Ship it');
    `,
      "Command.make('deploy').pipe(Command.withDescription('Ship it'));"
    );
  });

  it('reports a nested cli Flag call', () => {
    expectFixed(
      rule,
      `
      import * as Flag from 'effect/cli/Flag';

      export const flag = Flag.withDescription(Flag.withAlias(Flag.String('host'), 'h'), 'The host');
    `,
      "Flag.String('host').pipe(Flag.withAlias('h'), Flag.withDescription('The host'));"
    );
  });

  it('reports a module call around an existing pipe chain on the same module', () => {
    expectFixed(
      rule,
      `
      import * as Flag from 'effect/cli/Flag';

      export const baseUrl = Flag.optional(Flag.String('base-url').pipe(Flag.withDescription('API root (overrides FLOWIN_BASE_URL)')));
    `,
      "Flag.String('base-url').pipe(Flag.withDescription('API root (overrides FLOWIN_BASE_URL)'), Flag.optional);"
    );
  });

  it('allows a module call around a pipe chain on another module', () => {
    expectCleanWith(
      rule,
      `
      import { Effect, Option } from 'effect';

      export const value = Option.getOrNull(Effect.succeed(1).pipe(Effect.map(value => value + 1)));
    `
    );
  });

  it('resolves NodeRuntime named from @effect/platform-node', () => {
    expectFixed(
      rule,
      `
      import { Effect } from 'effect';

      import { NodeRuntime } from '@effect/platform-node';

      export const main = NodeRuntime.runMain(NodeRuntime.runMain(Effect.succeed(1)), { disableErrorReporting: true });
    `,
      'Effect.succeed(1).pipe(NodeRuntime.runMain, NodeRuntime.runMain({ disableErrorReporting: true }));'
    );
  });

  it('reports the map that supplies a nested effect', () => {
    expectFixed(
      rule,
      `${module}
      export const program = Effect.map(Effect.succeed(1), value => value + 1);
    `,
      'Effect.succeed(1).pipe(Effect.map(value => value + 1));'
    );
  });
});
