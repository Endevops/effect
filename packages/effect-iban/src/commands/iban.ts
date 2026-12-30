/**
 * @description `iban` command group -- validate, extract, compose, format and parse IBANs from the shell using the same Effect-native API the library
 * exports.
 *
 * Output is plain JSON values on stdout (never raw `Option` shapes). Invalid input and failed composition print their diagnostic and fail the
 * handler, so the process exits non-zero; compose success prints the bare IBAN for piping.
 */

import * as Argument from 'effect/cli/Argument';
import * as CliError from 'effect/cli/CliError';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';
import * as Console from 'effect/Console';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';

import type { IBAN } from '#/index.ts';

import { composeIBAN, extractIBAN, friendlyFormatIBAN, parseIBAN, validateIBAN } from '#/index.ts';

const format = /*@__PURE__*/ SchemaIssue.makeFormatterDefault();

const encodeJson = /*@__PURE__*/ Schema.encodeUnknownEffect(/*@__PURE__*/ Schema.fromJsonString(Schema.Unknown, { space: 2 }));

const failInvalid = (message: string): Effect.Effect<never, CliError.UserError> =>
  Effect.fail(CliError.UserError.make({ cause: message, userMessage: message }));

const plainIBAN = (iban: IBAN): Record<string, unknown> => ({
  value: iban.value,
  countryCode: iban.countryCode,
  checkDigits: iban.checkDigits,
  bban: iban.bban,
  accountNumber: Option.getOrNull(iban.accountNumber),
  bankIdentifier: Option.getOrNull(iban.bankIdentifier),
  branchIdentifier: Option.getOrNull(iban.branchIdentifier),
});

const validate = Command.make(
  'validate',
  { iban: Argument.String('iban'), noQRIBAN: Flag.Boolean('no-qriban').pipe(Flag.withDefault(false)) },
  ({ iban, noQRIBAN }) =>
    Effect.gen(function* () {
      const issue = yield* validateIBAN(Option.some(iban), { allowQRIBAN: !noQRIBAN });
      const valid = Option.isNone(issue);
      const output = yield* encodeJson({ valid, issue: Option.match(issue, { onNone: () => null, onSome: format }) });
      yield* Console.log(output);
      if (!valid) return yield* failInvalid('Invalid IBAN');
    })
);

const extract = Command.make('extract', { iban: Argument.String('iban') }, ({ iban }) =>
  Effect.gen(function* () {
    const result = yield* extractIBAN(Option.some(iban));
    const output = yield* encodeJson({
      iban: Option.getOrNull(result.iban),
      bban: Option.getOrNull(result.bban),
      countryCode: Option.getOrNull(result.countryCode),
      accountNumber: Option.getOrNull(result.accountNumber),
      branchIdentifier: Option.getOrNull(result.branchIdentifier),
      bankIdentifier: Option.getOrNull(result.bankIdentifier),
      valid: result.valid,
    });
    yield* Console.log(output);
    if (!result.valid) return yield* failInvalid('Invalid IBAN');
  })
);

const compose = Command.make(
  'compose',
  { country: Flag.String('country').pipe(Flag.optional), bban: Flag.String('bban').pipe(Flag.optional) },
  ({ country, bban }) =>
    Effect.gen(function* () {
      const result = yield* composeIBAN({ countryCode: Option.getOrNull(country), bban: Option.getOrNull(bban) });
      if (Option.isSome(result)) {
        yield* Console.log(result.value);
      } else {
        yield* Console.error('invalid country code or BBAN');
        return yield* failInvalid('invalid country code or BBAN');
      }
    })
);

const formatCommand = Command.make(
  'format',
  { iban: Argument.String('iban'), separator: Flag.String('separator').pipe(Flag.withDefault(' ')) },
  ({ iban, separator }) =>
    Effect.gen(function* () {
      const result = yield* friendlyFormatIBAN(Option.some(iban), separator);
      if (Option.isSome(result)) {
        yield* Console.log(result.value);
      } else {
        yield* Console.error('not a string');
        return yield* failInvalid('not a string');
      }
    })
);

const parse = Command.make('parse', { iban: Argument.String('iban') }, ({ iban }) =>
  parseIBAN(iban).pipe(
    Effect.matchEffect({
      onFailure: error =>
        Effect.gen(function* () {
          const text = yield* encodeJson({ _tag: error._tag, issue: format(error.issue) });
          yield* Console.error(text);
          return yield* failInvalid('Invalid IBAN');
        }),
      onSuccess: value => encodeJson(plainIBAN(value)).pipe(Effect.flatMap(text => Console.log(text))),
    })
  )
);

/**
 * @description The `iban` command group.
 */
export const ibanCommand = Command.make('iban').pipe(Command.withSubcommands([validate, extract, compose, formatCommand, parse]));
