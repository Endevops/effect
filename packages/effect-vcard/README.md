# @endevops/effect-vcard

Decode and encode vCard documents with [Effect](https://effect.website).

One `Schema` per version (`VCard21`, `VCard30`, `VCard40`), a union of the three, one codec per version plus a union codec that decodes any supported
format, and a plural codec that imports a whole multi-card file with partial success. It is a pure library with no I/O and no runtime dependencies
beyond `effect`.

## Features

- Full property coverage per version: 2.1 (the vCard 2.1 specification), 3.0 (RFC 2426) and 4.0 (RFC 6350)
- Version-tagged documents: `VCard = Schema.Union([VCard21, VCard30, VCard40])`, told apart by their `version` literal
- `VCardFromString` decodes 2.1, 3.0 or 4.0 text and encodes a document back to its own version
- Per-version codecs (`VCard21FromString`, `VCard30FromString`, `VCard40FromString`) that reject a card declaring another version
- `VCardsFromString` decodes every `BEGIN:VCARD` block in a file independently: good cards are returned, malformed cards become issues (with card
  index and line number where available) instead of failing the file. A file with no vCard block yields zero cards plus issues. The equivalent
  `parseVCards` / `formatVCards` functions are exported too.
- Properties a version document does not model are preserved, in order with duplicates and parameters, as `extensions` (`name`, `params`, `value`)
- Quoted-printable values on 2.1/3.0 cards are decoded (UTF-8) and re-emitted quoted-printable on encode
- Folded lines, text escapes, structured values (`N`, `ADR`, `ORG`) and parameters (`TYPE`, `PREF`, `MEDIATYPE`)
- Reports every problem it finds as a standard `SchemaIssue`, with a line number, instead of stopping at the first one
- Composes `FN` from `N` when a legacy card has no display name

## Install

```sh
pnpm add @endevops/effect-vcard effect
```

`effect` `^4.1.0` is a peer dependency. Node.js 26 or newer is required.

## Quick start

```ts
import { VCardFromString } from '@endevops/effect-vcard';
import { Schema } from 'effect';

const text = ['BEGIN:VCARD', 'VERSION:4.0', 'FN:Ada Lovelace', 'N:Lovelace;Ada;;;', 'EMAIL;TYPE=work:ada@example.com', 'END:VCARD'].join('\r\n');

const card = Schema.decodeSync(VCardFromString)(text);
// VCard40 { version: '4.0', formattedName: 'Ada Lovelace', emails: [VCardEntry { value: 'ada@example.com', types: ['work'] }], ... }

if (card.version === '4.0') {
  card.emails[0]?.value; // 'ada@example.com'
}

const encoded = Schema.encodeSync(VCardFromString)(card);
// 'BEGIN:VCARD\r\nVERSION:4.0\r\n...' - written back as 4.0
```

## Importing a whole file

```ts
import { VCardsFromString } from '@endevops/effect-vcard';
import { Schema } from 'effect';

const result = Schema.decodeSync(VCardsFromString)(fileText);
// result.cards: every card that decoded, each in its own version's document type
// result.issues: one VCardImportIssue per malformed card or stray line, with `cardIndex` and `line` where available
```

Encoding a `VCardImportResult` writes its cards back as one concatenated multi-card file; issues are not written. A file with no vCard block decodes
to zero cards plus issues, not an error.

## The document model

```ts
const VCard = Schema.Union([VCard21, VCard30, VCard40]);
```

Repeatable properties are arrays of `VCardEntry` (`value`, `types`, `pref?`, `encoding?`) or `VCardMedia` (`+ mediaType?`); list-valued properties are
`VCardTextList` (`values`, `types`, `pref?`, `encoding?`); `N` is `VCardName` and `ADR` is `VCardAddress`. Single-valued text properties keep just
their value, with the property's `ENCODING` kept alongside as e.g. `formattedNameEncoding`, `titleEncoding` or `noteEncoding` when it was
quoted-printable.

Each version document carries the properties its specification defines, plus two documented deviations for import compatibility: `EMAIL` on 2.1 and
`LANG` on 3.0 are typed fields, since real-world cards of those versions routinely carry them. The 4.0 document additionally has `impps`, `members`,
`clientPidMaps` and the rest.

Every property a version document does not model lands in its `extensions` array as a `VCardExtension` (`name`, `params`, `value`), preserving order,
duplicates and parameters:

```ts
// X-VAT-NUMBER:BE 0123.456.749  on a 3.0 card decodes to
{ name: 'X-VAT-NUMBER', params: [], value: 'BE 0123.456.749' }
```

## What is and is not preserved

- Kept on known properties: `TYPE`, `PREF` and `MEDIATYPE` parameters, plus `ENCODING=QUOTED-PRINTABLE` on 2.1/3.0 (see below). Other parameters on
  known properties (`VALUE`, `CHARSET`, `LANGUAGE`, `ALTID`, `PID`, ...) and group prefixes are dropped. On extensions, all parameters are kept.
- Extensions keep the raw property value as written (text escapes are not resolved) and are emitted again on encode, after the modeled properties.
  A property modeled by another version but not this one (say `LABEL` on a 4.0 card) is an extension here, not a typed field — except the two
  deviations above (`EMAIL` on 2.1, `LANG` on 3.0), which are typed.
- Quoted-printable (2.1/3.0 only): values are decoded from their UTF-8 bytes (`=XX` sequences, soft line breaks resolved while unfolding) before any
  further reading, and the encoding is preserved on the value, so encode re-emits quoted-printable and
  `decode(encode(decode(x)))` is stable. UTF-8 is the only charset scope: a `CHARSET` parameter is ignored and bytes are always read as UTF-8. The
  date/time and URI singletons (`BDAY`, `TZ`, `GEO`, `REV`, `UID`, ...) are decoded the same way but written back plain, without the encoding. On 4.0
  cards quoted-printable is not decoded.
- Base64 payloads (`ENCODING=b`, legacy `BASE64`) are kept as written, not decoded.
- Preference is spelled per version on encode. `TYPE=PREF` without an explicit `PREF` parameter decodes to `pref: 1` (types unchanged), and an
  explicit `PREF` parameter decodes to its number on any version; neither spelling invents a preference the other did not carry. On 4.0 the rank is
  written as a standalone `PREF=<n>` parameter and any `pref` type is folded into it, so 4.0 output never carries `TYPE=pref`. On 2.1/3.0 there is
  no `PREF` parameter: the rank is written as a merged `TYPE=...,pref`, so a `PREF=1` input normalizes to that spelling and a rank above 1 collapses
  to plain `TYPE=pref` (those versions distinguish only preferred from not; re-decoding yields `pref: 1`). A `PREF` parameter outside the RFC 6350
  range 1-100 (`0` included) is ignored, so a `TYPE=pref` on the same line still decodes to `pref: 1`.
- The single-card codecs stay strict: one card per document, a second card is an error. Use `VCardsFromString` for multi-card files.
- For single-valued properties, the first occurrence wins; later duplicates are ignored (they do not become extensions either).

## License

MIT
