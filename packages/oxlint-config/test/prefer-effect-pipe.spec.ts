import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

const module = "import { Array as Arr, Effect, Layer, Option, Schema } from 'effect';\n";

describe('endevops/prefer-effect-pipe', () => {
  runRule('prefer-effect-pipe', {
    valid: [
      {
        name: 'allows a call already written as a pipe chain',
        code: `${module}
      export const run = (organization: Option.Option<{ id: string }>) => organization.pipe(Option.map(one => one.id), Option.getOrNull);
    `,
      },
      {
        name: 'allows a subject passed to a function without the data-last form',
        // `Schema.decodeEffect(schema, options)` builds a decoder; the schema is not its subject.
        code: `${module}
      export const decode = Schema.decodeEffect(Schema.Array(Schema.String), { errors: 'all' });
    `,
      },
      {
        name: 'allows the data-last form of a dual, which is already pipeable',
        code: `${module}
      export const layer = Layer.provide(Layer.mergeAll(Layer.empty, Layer.empty));
    `,
      },
      {
        name: 'allows another object named Option',
        code: `
      import { Option } from 'somewhere-else';

      export const value = Option.getOrNull(Option.map(input, one => one.id));
    `,
      },
      {
        name: 'allows nesting on a module whose values are plain arrays',
        // `effect/Array` functions take and return plain arrays, which carry no `.pipe` method.
        code: `${module}
      export const joined = Arr.join(Arr.map(Arr.filter(rows, row => row.kept), row => row.name), ',');
    `,
      },
      {
        name: 'allows a module call around a pipe chain on another module',
        code: `
      import { Effect, Option } from 'effect';

      export const value = Option.getOrNull(Effect.succeed(1).pipe(Effect.map(value => value + 1)));
    `,
      },
    ],
    invalid: [
      {
        name: 'reports a nested call',
        code: `${module}
      export const fifth = Option.getOrNull(Option.map(organization, one => one.id));
    `,
        errors: [{ message: /Option\.getOrNull.*Option\.map.*pipe/s }],
        output: `${module}
      export const fifth = organization.pipe(Option.map(one => one.id), Option.getOrNull);
    `,
      },
      {
        name: 'hoists the subject out of the nest',
        code: `${module}
      export const decodeThird = Option.getOrNull(Option.map(organization, one => one.id));
    `,
        errors: [{ message: /Option\.getOrNull.*Option\.map.*pipe/s }],
        output: `${module}
      export const decodeThird = organization.pipe(Option.map(one => one.id), Option.getOrNull);
    `,
      },
      {
        name: 'keeps a call that has no data-last form as the head of the pipe',
        code: `${module}
      export const fifth = Schema.NullOr(Schema.Union([Schema.String, Schema.Number]));
    `,
        errors: 1,
        output: `${module}
      export const fifth = Schema.Union([Schema.String, Schema.Number]).pipe(Schema.NullOr);
    `,
      },
      {
        name: 'folds a three level nest into one chain',
        code: `${module}
      export const cancelAt = Schema.optional(Schema.NullOr(Schema.Union([Schema.Date, Schema.DateFromString])));
    `,
        errors: 1,
        output: `${module}
      export const cancelAt = Schema.Union([Schema.Date, Schema.DateFromString]).pipe(Schema.NullOr, Schema.optional);
    `,
      },
      {
        name: 'joins the pipe the call already ends in',
        code: `${module}
      export const cancelAt = Schema.NullOr(Schema.Union([Schema.Date, Schema.DateFromString])).pipe(Schema.optional);
    `,
        errors: 1,
        output: `${module}
      export const cancelAt = Schema.Union([Schema.Date, Schema.DateFromString]).pipe(Schema.NullOr, Schema.optional);
    `,
      },
      {
        name: 'reports a nested cli Command call',
        code: `
      import * as Command from 'effect/cli/Command';

      export const cmd = Command.withDescription(Command.make('deploy'), 'Ship it');
    `,
        errors: [{ message: /Command\.withDescription.*Command\.make.*pipe/s }],
        output: `
      import * as Command from 'effect/cli/Command';

      export const cmd = Command.make('deploy').pipe(Command.withDescription('Ship it'));
    `,
      },
      {
        name: 'resolves Command named from effect/cli',
        code: `
      import { Command } from 'effect/cli';

      export const cmd = Command.withDescription(Command.make('deploy'), 'Ship it');
    `,
        errors: [{ message: /Command\.withDescription.*Command\.make.*pipe/s }],
        output: `
      import { Command } from 'effect/cli';

      export const cmd = Command.make('deploy').pipe(Command.withDescription('Ship it'));
    `,
      },
      {
        name: 'reports a nested cli Flag call',
        code: `
      import * as Flag from 'effect/cli/Flag';

      export const flag = Flag.withDescription(Flag.withAlias(Flag.String('host'), 'h'), 'The host');
    `,
        errors: [{ message: /Flag\.withDescription.*Flag\.withAlias.*pipe/s }],
        output: `
      import * as Flag from 'effect/cli/Flag';

      export const flag = Flag.String('host').pipe(Flag.withAlias('h'), Flag.withDescription('The host'));
    `,
      },
      {
        name: 'reports a module call around an existing pipe chain on the same module',
        code: `
      import * as Flag from 'effect/cli/Flag';

      export const baseUrl = Flag.optional(Flag.String('base-url').pipe(Flag.withDescription('API root (overrides FLOWIN_BASE_URL)')));
    `,
        errors: 1,
        output: `
      import * as Flag from 'effect/cli/Flag';

      export const baseUrl = Flag.String('base-url').pipe(Flag.withDescription('API root (overrides FLOWIN_BASE_URL)'), Flag.optional);
    `,
      },
      {
        name: 'resolves NodeRuntime named from @effect/platform-node',
        code: `
      import { Effect } from 'effect';

      import { NodeRuntime } from '@effect/platform-node';

      export const main = NodeRuntime.runMain(NodeRuntime.runMain(Effect.succeed(1)), { disableErrorReporting: true });
    `,
        errors: 1,
        output: `
      import { Effect } from 'effect';

      import { NodeRuntime } from '@effect/platform-node';

      export const main = Effect.succeed(1).pipe(NodeRuntime.runMain, NodeRuntime.runMain({ disableErrorReporting: true }));
    `,
      },
      {
        name: 'reports the map that supplies a nested effect',
        code: `${module}
      export const program = Effect.map(Effect.succeed(1), value => value + 1);
    `,
        errors: 1,
        output: `${module}
      export const program = Effect.succeed(1).pipe(Effect.map(value => value + 1));
    `,
      },
    ],
  });
});
