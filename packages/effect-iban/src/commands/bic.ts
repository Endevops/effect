/**
 * @description `bic` command group -- validate and decode BIC/SWIFT codes from the shell, straight through the BIC schemas.
 */

import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';
import * as Console from 'effect/Console';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';

import { BICFromString, BICString } from '#/index.ts';

const format = SchemaIssue.makeFormatterDefault();

const decodeBICString = Schema.decodeEffect(BICString);
const decodeBIC = Schema.decodeEffect(BICFromString);
const encodeJson = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown, { space: 2 }));

const validate = Command.make('validate', { bic: Argument.String('bic') }, ({ bic }) =>
  Effect.gen(function* () {
    const result = yield* Effect.result(decodeBICString(bic));
    const output = yield* encodeJson(Result.isSuccess(result) ? { valid: true, issue: null } : { valid: false, issue: format(result.failure.issue) });
    yield* Console.log(output);
  })
);

const decode = (bic: string) =>
  Effect.gen(function* () {
    const result = yield* Effect.result(decodeBIC(bic));
    const output = yield* encodeJson(Result.isSuccess(result) ? result.success : { _tag: result.failure._tag, issue: format(result.failure.issue) });
    yield* Console.log(output);
  });

const extract = Command.make('extract', { bic: Argument.String('bic') }, ({ bic }) => decode(bic));

const parse = Command.make('parse', { bic: Argument.String('bic') }, ({ bic }) => decode(bic));

/**
 * @description The `bic` command group.
 */
export const bicCommand = Command.make('bic').pipe(Command.withSubcommands([validate, extract, parse]));
