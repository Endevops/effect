/**
 * @description `bic` command group -- validate and extract BIC/SWIFT codes from the shell, straight through the BIC schemas.
 *
 * Output is plain JSON values on stdout (never raw `Option` shapes). Invalid input prints its diagnostic and fails the handler, so the process exits
 * non-zero.
 */

import * as Argument from 'effect/cli/Argument';
import * as CliError from 'effect/cli/CliError';
import * as Command from 'effect/cli/Command';
import * as Console from 'effect/Console';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';

import { BICFromString, BICString } from '#/index.ts';

const format = /*@__PURE__*/ SchemaIssue.makeFormatterDefault();

const decodeBICString = /*@__PURE__*/ Schema.decodeEffect(BICString);
const decodeBIC = /*@__PURE__*/ Schema.decodeEffect(BICFromString);
const encodeJson = /*@__PURE__*/ Schema.encodeUnknownEffect(/*@__PURE__*/ Schema.fromJsonString(Schema.Unknown, { space: 2 }));

const failInvalid = (message: string): Effect.Effect<never, CliError.UserError> =>
  Effect.fail(CliError.UserError.make({ cause: message, userMessage: message }));

const validate = Command.make(
  'validate',
  { bic: Argument.String('bic') },
  Effect.fnUntraced(function* ({ bic }) {
    const result = yield* Effect.result(decodeBICString(bic));
    const valid = Result.isSuccess(result);
    const output = yield* encodeJson(valid ? { valid: true, issue: null } : { valid: false, issue: format(result.failure.issue) });
    yield* Console.log(output);
    if (!valid) return yield* failInvalid('Invalid BIC');
  })
);

const extract = Command.make(
  'extract',
  { bic: Argument.String('bic') },
  Effect.fnUntraced(function* ({ bic }) {
    const result = yield* Effect.result(decodeBIC(bic));
    if (Result.isSuccess(result)) {
      const decoded = result.success;
      const output = yield* encodeJson({
        value: decoded.value,
        bankCode: decoded.bankCode,
        countryCode: decoded.countryCode,
        locationCode: decoded.locationCode,
        branchCode: Option.getOrNull(decoded.branchCode),
        testBIC: decoded.testBIC,
      });
      yield* Console.log(output);
    } else {
      const text = yield* encodeJson({ _tag: result.failure._tag, issue: format(result.failure.issue) });
      yield* Console.error(text);
      return yield* failInvalid('Invalid BIC');
    }
  })
);

/**
 * @description The `bic` command group.
 */
export const bicCommand = Command.make('bic').pipe(Command.withSubcommands([validate, extract]));
