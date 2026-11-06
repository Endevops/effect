# @endevops/effect-coda

Parse Belgian [CODA](https://www.febelfin.be/en/standards/coda) bank statement files into typed, validated documents.

Built with [Effect](https://effect.website): `Schema` models, tagged errors, and an `Effect`-based parser. It is a pure library with no I/O and no runtime dependencies beyond `effect`.

## Features

- Parses complete CODA files, including multiple statements in one physical file
- Reads the ordered record sequence (header, balances, movements, information, free communications, trailer) as a state machine
- Validates record length, record order, record counts, debit/credit totals, dates, amounts, signs, and account structures
- Decodes the structured communication formats from Annex III (OGM/mod-97, ISO 11649, SEPA direct debits, terminal/card records, bills, and more)
- Exposes one decode-only `Schema`, so CODA text is decoded with the normal `Schema.decode*` functions and options
- Reports every problem as a standard `SchemaIssue`, with a line number, instead of stopping at the first one

## Install

```sh
pnpm add @endevops/effect-coda effect
```

`effect` `^4.1.2` is a peer dependency. Node.js 26 or newer is required.

## Quick start

```ts
import { CodaDocumentsFromString } from '@endevops/effect-coda';
import { Effect, Schema } from 'effect';

const program = Effect.gen(function* () {
  const documents = yield* Schema.decodeEffect(CodaDocumentsFromString())(text);
  const [statement] = documents;

  return statement?.movements ?? [];
});
```

`CodaDocumentsFromString()` returns a decode-only `Schema` from CODA text to an array of statements. It works with every `Schema.decode*` function and honours the usual parse options.

Encoding documents back to CODA text is intentionally unsupported.

## The parsed shape

```ts
import { Schema } from 'effect';

class CodaDocument extends Schema.Class<CodaDocument>('CodaDocument')({
  header: Schema.NullOr(CodaHeader),
  oldBalance: Schema.NullOr(CodaOldBalance),
  movements: Schema.Array(CodaMovement),
  newBalance: Schema.NullOr(CodaNewBalance),
  freeCommunications: Schema.Array(CodaFreeCommunication),
  trailer: Schema.NullOr(CodaTrailer),
}) {}
```

Each record carries the `lineNumber` it came from. A movement includes `sequenceNumber`, `detailNumber`, `sign`, `amount`, `valueDate`, `transactionCode`, `communication`, counterparty details, and its `information` records.

Amounts are always positive; `sign` (`'credit' | 'debit'`) carries the direction. Dates are normalised to `YYYY-MM-DD` strings.

| Record             | Type | Model                   |
| ------------------ | ---- | ----------------------- |
| Header             | `0`  | `CodaHeader`            |
| Old balance        | `1`  | `CodaOldBalance`        |
| Movement           | `2`  | `CodaMovement`          |
| Information        | `3`  | `CodaInformation`       |
| Free communication | `4`  | `CodaFreeCommunication` |
| New balance        | `8`  | `CodaNewBalance`        |
| Trailer            | `9`  | `CodaTrailer`           |

## Readable output

`toString()` renders a YAML-like tree, omitting null and empty fields:

```ts
console.log(String(document));
```

```text
CodaDocument statement 001 · 2026-11-03 · 2 movements
  header: CodaHeader
    creationDate: "2026-11-03"
    ...
  movements:
    - CodaMovement
      sequenceNumber: 1
      sign: debit
      amount: 1250.5
      communication: CodaCommunication
        type: structured
        format: "101"
        parsed: structuredCommunication
          reference: "123456789002"
          valid: true
```

Every model class implements the same format, so nested values can be printed on their own too.

## Options

```ts
Schema.decodeEffect(CodaDocumentsFromString({ yearBase: 1900 }))(text);
```

CODA dates are `DDMMYY` and the standard does not define the century, so `yearBase` (default `2000`) is an application choice. It applies to every date field: header, balance, movement and structured communication.

Trailer record `9` is validated by default: its record count and debit/credit totals are compared with the parsed records, and the multiple-file marker is checked against the surrounding statements. Set `validateTrailer: false` to skip those checks while still parsing the trailer fields:

```ts
Schema.decodeEffect(CodaDocumentsFromString({ validateTrailer: false }))(text);
```

Parse options are passed to the normal `Schema.decode*` call. By default decoding stops at the first problem; use `{ errors: 'all' }` to collect every problem:

```ts
Schema.decodeEffect(CodaDocumentsFromString())(text, { errors: 'all' });
```

## Structured communications

Every movement exposes a `communication`:

```ts
import { Schema } from 'effect';

class CodaCommunication extends Schema.Class<CodaCommunication>('CodaCommunication')({
  type: Schema.Literals(['unstructured', 'structured']),
  format: Schema.NullOr(Schema.String), // three-digit Annex III code, null for free text
  text: Schema.String,
  parsed: Schema.NullOr(CodaStructuredCommunication),
}) {}
```

`parsed` is a discriminated union tagged with `_tag` (`structuredCommunication`, `sepaDirectDebit`, `atmPosDebit`, `commercialBill`, …). Formats that are unknown are kept as `unknownStructured` so newer bank formats never break parsing.

## Errors

Failures are standard Effect `SchemaError` values, so they work with `Effect.catchTag`, `Schema.isSchemaError`, and the usual schema tooling. Every issue message carries the line number and the field that caused it.

```ts
const error = yield * Schema.decodeEffect(CodaDocumentsFromString())(text).pipe(Effect.flip);

error._tag; // "SchemaError"
error.message; // e.g. 'Line 3 (record 2.1): field "amount" must be 15 digits ...'
```

## Development

```sh
pnpm install
pnpm check      # format + lint
pnpm typecheck
pnpm test
pnpm build
```

Fixtures live in `src/fixtures/*.coda` and are fixed-width: every line is exactly 128 characters. See [AGENTS.md](./AGENTS.md) for detailed contributor notes.

## License

[MIT](./LICENSE) © Endevops
