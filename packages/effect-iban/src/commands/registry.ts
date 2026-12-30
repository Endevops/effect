/**
 * @description `registry` command -- reads the SWIFT IBAN registry text file and emits `src/data/countrySpecs.ts`.
 *
 * The text is decoded into `[label, cells]` lines, assembled into rows, and rendered as the bundled country table. Identifier ranges use one
 * coordinate system everywhere: 0-based, both ends inclusive, inside the BBAN. The SWIFT text states bank and branch positions 1-based inside the
 * BBAN, so conversion subtracts one from each end in exactly one place (`parsePosition`). The account range is the domestic account example located
 * in the IBAN example (trimmed to start after the bank/branch range when the domestic example includes that prefix), falling back to the BBAN
 * remainder after the bank/branch range when the example is missing, `N/A`, or in a domestic layout that does not appear verbatim in the IBAN.
 *
 * Countries the SWIFT text does not list keep the supplemental entries below (characteristics and BBAN format only, plus the French RIB check for the
 * territories sharing the French format), and ISO codes without IBAN rules stay as empty entries. National BBAN validators are code in
 * `src/checksums.ts`, referenced by name from `VALIDATORS`.
 */

import * as Arr from 'effect/Array';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';
import * as Console from 'effect/Console';
import * as Digest from 'effect/crypto/Digest';
import * as Effect from 'effect/Effect';
import * as FileSystem from 'effect/FileSystem';
import * as Option from 'effect/Option';
import * as Path from 'effect/Path';
import * as Record_ from 'effect/Record';
import * as Schema from 'effect/Schema';
import * as Str from 'effect/String';

import { IntFromDigits } from '#/parsing.ts';

/**
 * @description Raised by `registry build --check` when the committed table differs from the generated one.
 */
export class CountryTableMismatch
  extends /*@__PURE__*/ Schema.TaggedError<CountryTableMismatch, { readonly brand: unique symbol }>()('CountryTableMismatch', {
    target: Schema.String,
  }) {}

const decodeLines = (text: string): ReadonlyArray<readonly [string, ReadonlyArray<string>]> =>
  Arr.flatMap(Str.split(/\r?\n/)(text), line => {
    const [label, ...cells] = Arr.map(Str.split('\t')(line), Str.trim);
    return label === undefined || label === '' ? [] : [[label, cells] as const];
  });

const decodeInt = /*@__PURE__*/ Schema.decodeUnknownOption(IntFromDigits);

interface SupplementalSpec {
  readonly chars: number;
  readonly bbanRegexp: string;
}

/**
 * @description Countries with IBAN rules that the bundled SWIFT text does not list. `ibanRegistry` stays false for these.
 */
const SUPPLEMENTAL: Readonly<Record<string, SupplementalSpec>> = {
  AO: { chars: 25, bbanRegexp: '^[0-9]{21}$' },
  AX: { chars: 18, bbanRegexp: '^[0-9]{14}$' },
  BF: { chars: 28, bbanRegexp: '^[A-Z0-9]{2}[0-9]{22}$' },
  BJ: { chars: 28, bbanRegexp: '^[A-Z0-9]{2}[0-9]{22}$' },
  BL: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  CF: { chars: 27, bbanRegexp: '^[0-9]{23}$' },
  CG: { chars: 27, bbanRegexp: '^[0-9]{23}$' },
  CI: { chars: 28, bbanRegexp: '^[A-Z]{1}[0-9]{23}$' },
  CM: { chars: 27, bbanRegexp: '^[0-9]{23}$' },
  CV: { chars: 25, bbanRegexp: '^[0-9]{21}$' },
  DZ: { chars: 26, bbanRegexp: '^[0-9]{22}$' },
  GA: { chars: 27, bbanRegexp: '^[0-9]{23}$' },
  GF: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  GP: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  GQ: { chars: 27, bbanRegexp: '^[0-9]{23}$' },
  GW: { chars: 25, bbanRegexp: '^[A-Z]{2}[0-9]{19}$' },
  IR: { chars: 26, bbanRegexp: '^[0-9]{22}$' },
  KM: { chars: 27, bbanRegexp: '^[0-9]{23}$' },
  MA: { chars: 28, bbanRegexp: '^[0-9]{24}$' },
  MF: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  MG: { chars: 27, bbanRegexp: '^[0-9]{23}$' },
  ML: { chars: 28, bbanRegexp: '^[A-Z0-9]{2}[0-9]{22}$' },
  MQ: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  MZ: { chars: 25, bbanRegexp: '^[0-9]{21}$' },
  NC: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  NE: { chars: 28, bbanRegexp: '^[A-Z]{2}[0-9]{22}$' },
  PF: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  PM: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  RE: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  SN: { chars: 28, bbanRegexp: '^[A-Z]{2}[0-9]{22}$' },
  TD: { chars: 27, bbanRegexp: '^[0-9]{23}$' },
  TF: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  TG: { chars: 28, bbanRegexp: '^[A-Z]{2}[0-9]{22}$' },
  WF: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
  YT: { chars: 27, bbanRegexp: '^[0-9]{10}[A-Z0-9]{11}[0-9]{2}$' },
};

/**
 * @description ISO codes known to the bundled registry without IBAN rules.
 */
const EMPTY_CODES: ReadonlyArray<string> = [
  'AF',
  'AG',
  'AI',
  'AM',
  'AQ',
  'AR',
  'AS',
  'AU',
  'AW',
  'BB',
  'BD',
  'BM',
  'BN',
  'BO',
  'BQ',
  'BS',
  'BT',
  'BV',
  'BW',
  'BZ',
  'CA',
  'CC',
  'CD',
  'CK',
  'CL',
  'CN',
  'CO',
  'CU',
  'CW',
  'CX',
  'DM',
  'EC',
  'EH',
  'ER',
  'ET',
  'FJ',
  'FM',
  'GD',
  'GG',
  'GH',
  'GM',
  'GN',
  'GS',
  'GU',
  'GY',
  'HK',
  'HM',
  'HT',
  'ID',
  'IM',
  'IN',
  'IO',
  'JE',
  'JM',
  'JP',
  'KE',
  'KG',
  'KH',
  'KI',
  'KN',
  'KP',
  'KR',
  'KY',
  'LA',
  'LK',
  'LR',
  'LS',
  'MH',
  'MM',
  'MO',
  'MP',
  'MS',
  'MV',
  'MW',
  'MX',
  'MY',
  'NA',
  'NF',
  'NG',
  'NP',
  'NR',
  'NU',
  'NZ',
  'PA',
  'PE',
  'PG',
  'PH',
  'PN',
  'PR',
  'PW',
  'PY',
  'RW',
  'SB',
  'SG',
  'SH',
  'SJ',
  'SL',
  'SR',
  'SS',
  'SX',
  'SY',
  'SZ',
  'TC',
  'TH',
  'TJ',
  'TK',
  'TM',
  'TO',
  'TT',
  'TV',
  'TW',
  'TZ',
  'UG',
  'UM',
  'US',
  'UY',
  'UZ',
  'VC',
  'VE',
  'VI',
  'VN',
  'VU',
  'WS',
  'ZA',
  'ZM',
  'ZW',
];

/**
 * @description National BBAN validator per country, as the exported name in `src/checksums.ts`.
 */
const VALIDATORS: Readonly<Record<string, string>> = {
  BA: 'checkMod9710BBAN',
  BE: 'checkBelgianBBAN',
  BL: 'checkFrenchBBAN',
  CZ: 'checkCzechAndSlovakBBAN',
  EE: 'checkEstonianBBAN',
  ES: 'checkSpainBBAN',
  FR: 'checkFrenchBBAN',
  GF: 'checkFrenchBBAN',
  GP: 'checkFrenchBBAN',
  HR: 'checkCroatianBBAN',
  HU: 'checkHungarianBBAN',
  IT: 'checkItalianCINBBAN',
  MC: 'checkFrenchBBAN',
  ME: 'checkMod9710BBAN',
  MF: 'checkFrenchBBAN',
  MK: 'checkMod9710BBAN',
  MQ: 'checkFrenchBBAN',
  NC: 'checkFrenchBBAN',
  NO: 'checkNorwayBBAN',
  PF: 'checkFrenchBBAN',
  PL: 'checkPolandBBAN',
  PM: 'checkFrenchBBAN',
  PT: 'checkMod9710BBAN',
  RE: 'checkFrenchBBAN',
  RS: 'checkMod9710BBAN',
  SI: 'checkMod9710BBAN',
  SK: 'checkCzechAndSlovakBBAN',
  SM: 'checkItalianCINBBAN',
  TF: 'checkFrenchBBAN',
  WF: 'checkFrenchBBAN',
  YT: 'checkFrenchBBAN',
};

const buildRegexp = (format: string): string => {
  const segments: Array<readonly [string, number]> = [];
  for (const match of Str.matchAll(/([0-9]+)!(.)/g)(format)) {
    const amount = Number(match[1]);
    const type = match[2];
    const charClass = type === 'c' ? '[A-Z0-9]' : type === 'n' ? '[0-9]' : '[A-Z]';
    const last = segments.at(-1);
    if (last !== undefined && last[0] === charClass) segments[segments.length - 1] = [charClass, last[1] + amount];
    else segments.push([charClass, amount]);
  }
  return `^${Arr.join('')(Arr.map(segments, ([charClass, amount]) => `${charClass}{${amount}}`))}$`;
};

/**
 * @description Convert a SWIFT 1-based inclusive BBAN position (`"1-4"`) to the single internal system: 0-based inclusive (`"0-3"`). Empty and `N/A`
 * positions have no identifier.
 */
const parsePosition = (position: string): Option.Option<string> => {
  const match = /^([0-9]+)-([0-9]+)$/.exec(Str.trim(position));
  return match === null ? Option.none() : Option.some(`${Number(match[1]) - 1}-${Number(match[2]) - 1}`);
};

const rangeEnd = (range: Option.Option<string>): number =>
  range.pipe(
    Option.flatMap(value => Option.fromNullishOr(Str.split('-')(value)[1])),
    Option.map(Number),
    Option.getOrElse(() => -1)
  );

const deriveAccountRange = (
  bank: Option.Option<string>,
  branch: Option.Option<string>,
  bbanLength: number,
  domesticExample: string,
  ibanExample: string
): Option.Option<string> => {
  const prefixEnd = Math.max(rangeEnd(bank), rangeEnd(branch));
  const normalized = Str.toUpperCase(Str.replaceAll(/[^A-Za-z0-9]/g, '')(domesticExample));
  if (normalized !== '' && normalized !== 'NA') {
    const index = Str.indexOf(normalized)(ibanExample);
    if (Option.isSome(index) && index.value >= 4) {
      const foundStart = index.value - 4;
      const end = foundStart + Str.length(normalized) - 1;
      const start = foundStart > prefixEnd ? foundStart : prefixEnd + 1;
      if (start <= end && end < bbanLength) return Option.some(`${start}-${end}`);
    }
  }
  return prefixEnd + 1 <= bbanLength - 1 ? Option.some(`${prefixEnd + 1}-${bbanLength - 1}`) : Option.none();
};

interface RawRow {
  code?: string;
  sepa?: boolean;
  length?: number;
  structure?: string;
  bankPosition?: string;
  branchPosition?: string;
  accountExample?: string;
  ibanExample?: string;
}

const LABEL_HANDLERS: Readonly<Record<string, (row: RawRow, value: string) => void>> = {
  'IBAN prefix country code (ISO 3166)': (row, value) => {
    row.code = value;
  },
  'SEPA country': (row, value) => {
    row.sepa = value === 'Yes';
  },
  'IBAN length': (row, value) => {
    Option.match(decodeInt(value), { onNone: () => delete row.length, onSome: length => (row.length = length) });
  },
  'BBAN structure': (row, value) => {
    row.structure = value;
  },
  'Bank identifier position within the BBAN': (row, value) => {
    row.bankPosition = value;
  },
  'Branch identifier position within the BBAN': (row, value) => {
    row.branchPosition = value;
  },
  'Domestic account number example': (row, value) => {
    row.accountExample = value;
  },
  'IBAN electronic format example': (row, value) => {
    row.ibanExample = value;
  },
};

const buildRawRows = (lines: ReadonlyArray<readonly [string, ReadonlyArray<string>]>): ReadonlyArray<RawRow> => {
  const rows: Array<RawRow> = [];
  for (const [label, values] of lines) {
    Arr.forEach(values, (value, index) => {
      const row: RawRow = (rows[index] ??= {});
      LABEL_HANDLERS[label]?.(row, value);
    });
  }
  return rows;
};

type Field = readonly [string, string];

const renderEntry = (code: string, fields: ReadonlyArray<Field>): string => {
  if (fields.length === 0) return `  ${code}: {},`;
  const body = Arr.join(', ')(Arr.map(fields, ([key, value]) => `${key}: ${value}`));
  const single = `  ${code}: { ${body} },`;
  if (Str.length(single) <= 150) return single;
  return Arr.join('\n')([`  ${code}: {`, ...Arr.map(fields, ([key, value]) => `    ${key}: ${value},`), '  },']);
};

const withValidation = (code: string, fields: Array<Field>): Array<Field> => {
  const validation = VALIDATORS[code];
  if (validation !== undefined) fields.push(['bbanValidation', validation]);
  return fields;
};

const swiftEntryFields = (row: RawRow, code: string, length: number, structure: string): ReadonlyArray<Field> => {
  const bank = parsePosition(row.bankPosition ?? '');
  const branch = parsePosition(row.branchPosition ?? '');
  const account = deriveAccountRange(bank, branch, length - 4, row.accountExample ?? '', row.ibanExample ?? '');
  const fields: Array<Field> = withValidation(code, [
    ['chars', `${length}`],
    ['bbanRegexp', `'${buildRegexp(structure)}'`],
  ]);
  fields.push(['ibanRegistry', 'true']);
  if (row.sepa === true) fields.push(['sepa', 'true']);
  if (Option.isSome(bank)) fields.push(['bankIdentifier', `'${bank.value}'`]);
  if (Option.isSome(branch)) fields.push(['branchIdentifier', `'${branch.value}'`]);
  if (Option.isSome(account)) fields.push(['accountIdentifier', `'${account.value}'`]);
  return fields;
};

const supplementalEntryFields = (code: string, spec: SupplementalSpec): ReadonlyArray<Field> =>
  withValidation(code, [
    ['chars', `${spec.chars}`],
    ['bbanRegexp', `'${spec.bbanRegexp}'`],
  ]);

/**
 * @description Render the complete `src/data/countrySpecs.ts` source for one SWIFT registry text, including the SHA-256 of that text as provenance.
 */
export function buildCountrySpecsSource(hash: string): (text: string) => string;
export function buildCountrySpecsSource(text: string, hash: string): string;
export function buildCountrySpecsSource(textOrHash: string, maybeHash?: string): string | ((text: string) => string) {
  if (maybeHash === undefined) {
    const hash = textOrHash;
    return text => buildCountrySpecsSource(text, hash);
  }
  const text = textOrHash;
  const hash = maybeHash;
  const rows = buildRawRows(decodeLines(text));
  const entries = new Map<string, ReadonlyArray<Field>>();

  for (const row of rows) {
    if (row.code === undefined || row.length === undefined || row.structure === undefined) continue;
    entries.set(row.code, swiftEntryFields(row, row.code, row.length, row.structure));
  }

  for (const [code, spec] of Record_.toEntries(SUPPLEMENTAL)) entries.set(code, supplementalEntryFields(code, spec));

  for (const code of EMPTY_CODES) entries.set(code, []);

  const validatorNames = [
    ...new Set(Arr.flatMap([...entries.values()], fields => Arr.flatMap(fields, ([key, value]) => (key === 'bbanValidation' ? [value] : [])))),
  ].sort();
  const codes = [...entries.keys()].sort();

  return Arr.join('\n')([
    '// Generated by `pnpm registry:cli build` from the bundled SWIFT IBAN registry text. Do not edit by hand.',
    `// Source: registry/registry.txt`,
    `// SHA-256: ${hash}`,
    `// Identifier ranges are BBAN coordinates: 0-based, both ends inclusive.`,
    '',
    `import type { CountryDefinition } from '#/country.ts';`,
    '',
    'import {',
    ...Arr.map(validatorNames, name => `  ${name},`),
    `} from '#/checksums.ts';`,
    '',
    'export const countrySpecs = {',
    ...Arr.flatMap(codes, code => {
      const fields = entries.get(code);
      return fields === undefined ? [] : [renderEntry(code, fields)];
    }),
    '} satisfies Record<string, CountryDefinition>;',
    '',
  ]);
}

const build = Command.make(
  'build',
  {
    input: Flag.String('input').pipe(Flag.withDefault('registry/registry.txt')),
    output: Flag.String('output').pipe(Flag.optional),
    check: Flag.Boolean('check').pipe(Flag.withDefault(false)),
  },
  ({ input, output, check }) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const digest = yield* Digest.Digest;
      const bytes = yield* fs.readFile(input);
      const hash = yield* digest.digestHex(Digest.sha256, bytes);
      // True ISO-8859-1 (WHATWG labels map 0x80-0x9F to Windows-1252), so the provenance hash matches the file bytes.
      const text = Arr.join('')(Arr.map([...bytes], byte => String.fromCharCode(byte)));
      const source = buildCountrySpecsSource(text, hash);
      if (check) {
        const target = Option.getOrElse(output, () => 'src/data/countrySpecs.ts');
        const committed = yield* fs.readFileString(path.resolve(target), 'utf8');
        if (committed !== source) return yield* CountryTableMismatch.make({ target });
        yield* Console.log(`${target} matches the generated country table`);
        return;
      }
      if (Option.isSome(output)) {
        yield* fs.writeFileString(path.resolve(output.value), source);
        yield* Console.log(`wrote ${output.value}`);
      } else {
        yield* Console.log(source);
      }
    })
);

/**
 * @description The `registry` command group.
 */
export const registryCommand = Command.make('registry').pipe(Command.withSubcommands([build]));
