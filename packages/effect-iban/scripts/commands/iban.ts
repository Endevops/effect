/**
 * @description `iban` command group -- validate, extract, compose and format IBANs from the shell using the same Effect-native API the library
 * exports.
 */
import { Console, Effect, Option, SchemaIssue } from 'effect';
import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';

import { composeIBAN, extractIBAN, friendlyFormatIBAN, parseIBAN, validateIBAN } from '../../src/index.ts';

const format = SchemaIssue.makeFormatterDefault();

const validate = Command.make(
  'validate',
  { iban: Argument.String('iban'), noQRIBAN: Flag.Boolean('no-qriban').pipe(Flag.withDefault(false)) },
  ({ iban, noQRIBAN }) =>
    Effect.gen(function* () {
      const issue = yield* validateIBAN(Option.some(iban), { allowQRIBAN: !noQRIBAN });
      yield* Console.log(
        JSON.stringify({ valid: Option.isNone(issue), issue: Option.match(issue, { onNone: () => null, onSome: format }) }, null, 2)
      );
    })
);

const extract = Command.make('extract', { iban: Argument.String('iban') }, ({ iban }) =>
  Effect.gen(function* () {
    const result = yield* extractIBAN(Option.some(iban));
    yield* Console.log(JSON.stringify({ ...result, iban: Option.getOrNull(result.iban) }, null, 2));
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
        onFailure: error => Console.error(JSON.stringify({ _tag: error._tag, issue: format(error.issue) }, null, 2)),
        onSuccess: value => Console.log(JSON.stringify(value, null, 2)),
      })
    );
  })
);

/**
 * @description The `iban` command group.
 */
export const ibanCommand = Command.make('iban').pipe(Command.withSubcommands([validate, extract, compose, formatCommand, parse]));
