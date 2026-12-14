/**
 * @description `iban` command group -- validate, extract, compose and format IBANs from the shell using the same Effect-native API the library
 * exports.
 */

import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';
import * as Console from 'effect/Console';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';

import { composeIBAN, extractIBAN, friendlyFormatIBAN, parseIBAN, validateIBAN } from '#/index.ts';

const format = SchemaIssue.makeFormatterDefault();

const encodeJson = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown, { space: 2 }));

const validate = Command.make(
  'validate',
  { iban: Argument.String('iban'), noQRIBAN: Flag.Boolean('no-qriban').pipe(Flag.withDefault(false)) },
  ({ iban, noQRIBAN }) =>
    Effect.gen(function* () {
      const issue = yield* validateIBAN(Option.some(iban), { allowQRIBAN: !noQRIBAN });
      const output = yield* encodeJson({ valid: Option.isNone(issue), issue: Option.match(issue, { onNone: () => null, onSome: format }) });
      yield* Console.log(output);
    })
);

const extract = Command.make('extract', { iban: Argument.String('iban') }, ({ iban }) =>
  Effect.gen(function* () {
    const result = yield* extractIBAN(Option.some(iban));
    const output = yield* encodeJson({ ...result, iban: Option.getOrNull(result.iban) });
    yield* Console.log(output);
  })
);

const compose = Command.make(
  'compose',
  { country: Flag.String('country').pipe(Flag.optional), bban: Flag.String('bban').pipe(Flag.optional) },
  ({ country, bban }) =>
    Effect.gen(function* () {
      const result = yield* composeIBAN({ countryCode: Option.getOrNull(country), bban: Option.getOrNull(bban) });
      yield* Console.log(result.pipe(Option.getOrElse(() => 'invalid country code or BBAN')));
    })
);

const formatCommand = Command.make(
  'format',
  { iban: Argument.String('iban'), separator: Flag.String('separator').pipe(Flag.withDefault(' ')) },
  ({ iban, separator }) =>
    Effect.gen(function* () {
      const result = yield* friendlyFormatIBAN(Option.some(iban), separator);
      yield* Console.log(result.pipe(Option.getOrElse(() => 'not a string')));
    })
);

const parse = Command.make('parse', { iban: Argument.String('iban') }, ({ iban }) =>
  parseIBAN(iban).pipe(
    Effect.matchEffect({
      onFailure: error => encodeJson({ _tag: error._tag, issue: format(error.issue) }).pipe(Effect.flatMap(text => Console.error(text))),
      onSuccess: value => encodeJson(value).pipe(Effect.flatMap(text => Console.log(text))),
    })
  )
);

/**
 * @description The `iban` command group.
 */
export const ibanCommand = Command.make('iban').pipe(Command.withSubcommands([validate, extract, compose, formatCommand, parse]));
