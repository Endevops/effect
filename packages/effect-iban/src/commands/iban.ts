/**
 * @description `iban` command group -- validate, extract, compose and format IBANs from the shell using the same Effect-native API the library
 * exports.
 */
import { Console, Effect, Option, Schema, SchemaIssue } from 'effect';
import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';

import { composeIBAN, extractIBAN, friendlyFormatIBAN, parseIBAN, validateIBAN } from '#/index.ts';

const format = SchemaIssue.makeFormatterDefault();

const encodeJson = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown, { space: 2 }));

const validate = Command.make(
  'validate',
  { iban: Argument.String('iban'), noQRIBAN: Flag.Boolean('no-qriban').pipe(Flag.withDefault(false)) },
  ({ iban, noQRIBAN }) =>
    Effect.gen(function* () {
      const issue = yield* validateIBAN(Option.some(iban), { allowQRIBAN: !noQRIBAN });
      yield* Console.log(yield* encodeJson({ valid: Option.isNone(issue), issue: Option.match(issue, { onNone: () => null, onSome: format }) }));
    })
);

const extract = Command.make('extract', { iban: Argument.String('iban') }, ({ iban }) =>
  Effect.gen(function* () {
    const result = yield* extractIBAN(Option.some(iban));
    yield* Console.log(yield* encodeJson({ ...result, iban: Option.getOrNull(result.iban) }));
  })
);

const compose = Command.make(
  'compose',
  { country: Flag.optional(Flag.String('country')), bban: Flag.optional(Flag.String('bban')) },
  ({ country, bban }) =>
    Effect.gen(function* () {
      const result = yield* composeIBAN({ countryCode: Option.getOrNull(country), bban: Option.getOrNull(bban) });
      yield* Console.log(Option.getOrElse(result, () => 'invalid country code or BBAN'));
    })
);

const formatCommand = Command.make(
  'format',
  { iban: Argument.String('iban'), separator: Flag.String('separator').pipe(Flag.withDefault(' ')) },
  ({ iban, separator }) =>
    Effect.gen(function* () {
      const result = yield* friendlyFormatIBAN(Option.some(iban), separator);
      yield* Console.log(Option.getOrElse(result, () => 'not a string'));
    })
);

const parse = Command.make('parse', { iban: Argument.String('iban') }, ({ iban }) =>
  Effect.gen(function* () {
    yield* parseIBAN(iban).pipe(
      Effect.matchEffect({
        onFailure: error =>
          Effect.gen(function* () {
            yield* Console.error(yield* encodeJson({ _tag: error._tag, issue: format(error.issue) }));
          }),
        onSuccess: value =>
          Effect.gen(function* () {
            yield* Console.log(yield* encodeJson(value));
          }),
      })
    );
  })
);

/**
 * @description The `iban` command group.
 */
export const ibanCommand = Command.make('iban').pipe(Command.withSubcommands([validate, extract, compose, formatCommand, parse]));
