/**
 * @description `bic` command group -- validate and decode BIC/SWIFT codes from the shell, straight through the BIC schemas.
 */
import { Console, Effect, Result, Schema, SchemaIssue } from 'effect';
import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';

import { BICFromString, BICString } from '#/index.ts';

const format = SchemaIssue.makeFormatterDefault();

const decodeBICString = Schema.decodeEffect(BICString);
const decodeBIC = Schema.decodeEffect(BICFromString);

const validate = Command.make('validate', { bic: Argument.String('bic') }, ({ bic }) =>
  Effect.gen(function* () {
    const result = yield* Effect.result(decodeBICString(bic));
    yield* Console.log(
      JSON.stringify(Result.isSuccess(result) ? { valid: true, issue: null } : { valid: false, issue: format(result.failure.issue) }, null, 2)
    );
  })
);

const decode = (bic: string) =>
  Effect.gen(function* () {
    const result = yield* Effect.result(decodeBIC(bic));
    yield* Console.log(
      JSON.stringify(Result.isSuccess(result) ? result.success : { _tag: result.failure._tag, issue: format(result.failure.issue) }, null, 2)
    );
  });

const extract = Command.make('extract', { bic: Argument.String('bic') }, ({ bic }) => decode(bic));

const parse = Command.make('parse', { bic: Argument.String('bic') }, ({ bic }) => decode(bic));

/**
 * @description The `bic` command group.
 */
export const bicCommand = Command.make('bic').pipe(Command.withSubcommands([validate, extract, parse]));
