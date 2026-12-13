# @endevops/effect-vcard

Decode and encode vCard documents with [Effect](https://effect.website).

One `Schema` per version (`VCard21`, `VCard30`, `VCard40`), a union of the three, and one codec per version plus a union codec that decodes any supported
format. It is a pure library with no I/O and no runtime dependencies beyond `effect`.

## Features

- Full property coverage per version: 2.1 (the vCard 2.1 specification), 3.0 (RFC 2426) and 4.0 (RFC 6350)
- Version-tagged documents: `VCard = Schema.Union([VCard21, VCard30, VCard40])`, told apart by their `version` literal
- `VCardFromString` decodes 2.1, 3.0 or 4.0 text and encodes a document back to its own version
- Per-version codecs (`VCard21FromString`, `VCard30FromString`, `VCard40FromString`) that reject a card declaring another version
- Folded lines, text escapes, structured values (`N`, `ADR`, `ORG`), group prefixes and parameters (`TYPE`, `PREF`, `MEDIATYPE`)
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

## The document model

```ts
const VCard = Schema.Union([VCard21, VCard30, VCard40]);

class VCard40 extends Schema.Class<VCard40>('VCard40')({
  version: Schema.Literal('4.0'),
  formattedName: Schema.String,
  name: Schema.optional(VCardName),
  nicknames: Schema.Array(VCardTextList),
  photos: Schema.Array(VCardMedia),
  // ... every property RFC 6350 defines
}) {}
```

Repeatable properties are arrays of `VCardEntry` (`value`, `types`, `pref?`) or `VCardMedia` (`+ mediaType?`); list-valued properties are
`VCardTextList` (`values`, `types`, `pref?`); `N` is `VCardName` and `ADR` is `VCardAddress`. Single-valued text properties keep just their value.

Each version document carries only the properties its specification defines, so a 2.1 card is a `VCard21` with no `emails` field, while the 4.0 document
has `impps`, `members`, `clientPidMaps` and the rest.

## What is and is not preserved

- Parameters preserved: `TYPE`, `PREF` and `MEDIATYPE` on repeatable properties. Other parameters (`VALUE`, `ENCODING`, `CHARSET`, `LANGUAGE`, `ALTID`,
  `PID`, ...) and group prefixes are dropped.
- Legacy 2.1/3.0 payload encodings (quoted-printable, base64) are kept as written, not decoded.
- Only one card per document is supported.
- For single-valued properties, the first occurrence wins; later duplicates are ignored.

## License

MIT
