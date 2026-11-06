# @endevops/effect-coda

Parse Belgian [CODA](https://www.febelfin.be/en/standards/coda) bank statement files into typed, validated documents.

Built with [Effect](https://effect.website): `Schema` models, tagged errors, and an `Effect`-based parser. It is a pure library with no I/O and no runtime dependencies beyond `effect`.

## Features

- Parses complete CODA files, including multiple statements in one physical file
- Reads the ordered record sequence (header, balances, movements, information, free communications, trailer) as a state machine
- Validates record length, record order, record counts, debit/credit totals, dates, amounts, signs, and account structures
- Decodes the structured communication formats from Annex III (OGM/mod-97, ISO 11649, SEPA direct debits, terminal/card records, bills, and more)
- Reports every problem with a line number and a tagged `reason`, instead of stopping at the first one
- Ships a decode-only `Schema` so CODA text can be used wherever an Effect schema is expected

## Install

```sh
pnpm add @endevops/effect-coda effect
```

`effect` `^4.1.2` is a peer dependency. Node.js 26 or newer is required.

## Quick start

### Effect API

```ts
import { parseCoda } from '@endevops/effect-coda';
import { Effect } from 'effect';

const program = Effect.gen(function* () {
  const documents = yield* parseCoda(text);
  const [statement] = documents;

  return statement?.movements ?? [];
});
```

`parseCoda` fails with a single `CodaParsingError` when the file has any problem. `error.reason` holds the concrete tagged reason; `error.message` summarises it, including the total error count.

### Result API

When you want all problems instead of only the first:

```ts
import { parseCodaResult } from '@endevops/effect-coda';
import { Result } from 'effect';

const result = parseCodaResult(text);

if (Result.isFailure(result)) {
  for (const error of result.failure) {
    console.error(error.message);
    console.error(error.reason._tag, error.reason);
  }
} else {
  const documents = result.success;
}
```

On failure the `Result` carries every problem found and no documents; on success it carries every statement.

### Schema API

```ts
import { CodaDocumentsFromString } from '@endevops/effect-coda';
import { Schema } from 'effect';

const documents = Schema.decodeSync(CodaDocumentsFromString)(text);
```

Encoding documents back to CODA text is intentionally unsupported; the schema is decode-only.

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

## Options

```ts
parseCoda(text, new CodaParseOptions({ yearBase: 1900 }));
```

CODA dates are `DDMMYY` and the standard does not define the century, so `yearBase` (default `2000`) is an application choice. It applies to every date field: header, balance, movement and structured communication.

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

You can also decode a reference on its own:

```ts
import { decodeStructuredCommunication } from '@endevops/effect-coda';

const result = decodeStructuredCommunication('101', '123456789002');
// Result success: { _tag: 'structuredCommunication', reference: '123456789002', valid: true }
```

On failure the result carries every malformed field as an issue.

## Errors

All failures are `CodaParsingError` values wrapping one of these tagged reasons:

`InvalidRecordLengthError`, `UnknownRecordTypeError`, `UnknownArticleCodeError`, `UnknownAccountStructureError`, `InvalidFieldError`, `InvalidDateError`, `InvalidAmountError`, `InvalidSignError`, `RecordOrderError`, `MissingRecordError`, `OrphanRecordError`, `RecordCountMismatchError`, `TotalMismatchError`, `SchemaValidationError`, `InvalidStructuredFieldError`.

Match on `error.reason._tag` to react to a specific problem.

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
