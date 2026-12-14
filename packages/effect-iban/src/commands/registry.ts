/**
 * @description `registry` command -- reads the SWIFT IBAN registry text file and emits the country data as JSON.
 *
 * The text is decoded into `[label, cells]` lines by Schema, assembled into rows, and the rows are decoded again against the row schema before
 * anything is written.
 */

import * as Arr from 'effect/Array';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';
import * as Console from 'effect/Console';
import * as Effect from 'effect/Effect';
import * as FileSystem from 'effect/FileSystem';
import * as Option from 'effect/Option';
import * as Path from 'effect/Path';
import * as Schema from 'effect/Schema';
import * as SchemaTransformation from 'effect/SchemaTransformation';
import * as Str from 'effect/String';

import { IntFromDigits } from '#/index.ts';

interface RegistryRowData {
  countryName?: string;
  code?: string;
  sepa?: boolean;
  length?: number;
  bbanRegexp?: string;
  bankIdentifier?: string;
  branchIdentifier?: string;
  accountIdentifier?: string;
  ibanExample?: string;
  accountExample?: string;
}

/**
 * @description One country row of the registry. Every field is optional because the text file fills them label by label.
 */
const RegistryRow = Schema.Struct({
  countryName: Schema.optional(Schema.String),
  code: Schema.optional(Schema.String),
  sepa: Schema.optional(Schema.Boolean),
  length: Schema.optional(Schema.Int),
  bbanRegexp: Schema.optional(Schema.String),
  bankIdentifier: Schema.optional(Schema.String),
  branchIdentifier: Schema.optional(Schema.String),
  accountIdentifier: Schema.optional(Schema.String),
  ibanExample: Schema.optional(Schema.String),
  accountExample: Schema.optional(Schema.String),
});

/**
 * @description The whole registry: one row per country.
 */
const Registry = Schema.Array(RegistryRow);

/**
 * @description The registry text decoded into `[label, country cells]` lines. Encoding joins them back.
 */
const RegistryLines = Schema.String.pipe(
  Schema.decodeTo(
    Schema.Array(Schema.Tuple([Schema.String, Schema.Array(Schema.String)])),
    SchemaTransformation.transform<ReadonlyArray<readonly [string, ReadonlyArray<string>]>, string>({
      decode: text =>
        Arr.flatMap(Str.split(/\r?\n/)(text), line => {
          const [label, ...cells] = Arr.map(Str.split('\t')(line), Str.trim);
          return label === undefined || label === '' ? [] : [[label, cells] as const];
        }),
      encode: lines => Arr.join('\n')(Arr.map(lines, ([label, cells]) => Arr.join('\t')([label, ...cells]))),
    })
  )
);

const decodeIntUnknown = Schema.decodeUnknownOption(IntFromDigits);
const encodeJson = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown, { space: 2 }));
const decodeRegistryLines = Schema.decodeUnknownEffect(RegistryLines);
const decodeRegistry = Schema.decodeUnknownEffect(Registry);

const buildRegexp = (format: string): string =>
  `^${Arr.join('')(
    Arr.map(
      Arr.fromIterable(Str.matchAll(/([0-9]+)!(.)/g)(format)),
      ([, amount, type]) => `${type === 'c' ? '[A-Z0-9]' : type === 'n' ? '[0-9]' : '[A-Z]'}{${amount}}`
    )
  )}$`;

const fixRanges = (ranges: string): Option.Option<string> =>
  ranges === ''
    ? Option.none()
    : Option.all(Arr.map(Str.split('-')(ranges), value => decodeIntUnknown(value))).pipe(
        Option.map(values => Arr.join('-')(Arr.map(values, value => `${value - 1}`)))
      );

/**
 * @description Assemble the country rows from the label/cell lines, exactly like the Ruby builder.
 */
const buildRows = (lines: ReadonlyArray<readonly [string, ReadonlyArray<string>]>): ReadonlyArray<RegistryRowData> => {
  const rows: Array<RegistryRowData> = [];

  for (const [label, values] of lines) {
    Arr.forEach(values, (value, index) => {
      rows[index] ??= {};
      const row = rows[index]!;
      switch (label) {
        case 'Name of country':
          row.countryName = value;
          break;
        case 'IBAN prefix country code (ISO 3166)':
          row.code = value;
          break;
        case 'SEPA country':
          row.sepa = value === 'Yes';
          break;
        case 'IBAN length':
          Option.match(decodeIntUnknown(value), { onNone: () => delete row.length, onSome: length => (row.length = length) });
          break;
        case 'BBAN structure':
          row.bbanRegexp = buildRegexp(value);
          break;
        case 'Bank identifier position within the BBAN':
          Option.match(fixRanges(value), { onNone: () => delete row.bankIdentifier, onSome: range => (row.bankIdentifier = range) });
          break;
        case 'Branch identifier position within the BBAN':
          Option.match(fixRanges(value), { onNone: () => delete row.branchIdentifier, onSome: range => (row.branchIdentifier = range) });
          break;
        case 'IBAN electronic format example':
          row.ibanExample = value;
          break;
        case 'Domestic account number example':
          row.accountExample = Str.replaceAll(' ', '')(value);
          break;
      }
    });
  }

  for (const row of rows) {
    if (row.ibanExample === undefined || row.accountExample === undefined) continue;
    const ibanExample = row.ibanExample;
    const accountExample = row.accountExample;
    Option.match(Str.indexOf(accountExample)(ibanExample), {
      onNone: () => {},
      onSome: position => (row.accountIdentifier = `${position}-${position + accountExample.length}`),
    });
  }

  return rows;
};

const build = Command.make(
  'build',
  { input: Flag.String('input').pipe(Flag.withDefault('registry/registry.txt')), output: Flag.String('output').pipe(Flag.optional) },
  ({ input, output }) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const text = yield* fs.readFileString(input, 'latin1');
      const lines = yield* decodeRegistryLines(text);
      const rows = yield* decodeRegistry(buildRows(lines));
      const json = yield* encodeJson(rows);
      if (Option.isSome(output)) {
        yield* fs.writeFileString(path.resolve(output.value), `${json}\n`);
        yield* Console.log(`wrote ${output.value}`);
      } else {
        yield* Console.log(json);
      }
    })
);

/**
 * @description The `registry` command group.
 */
export const registryCommand = Command.make('registry').pipe(Command.withSubcommands([build]));
