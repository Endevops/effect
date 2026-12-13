# @endevops/effect-vcard

Encode and decode vCard contacts with [Effect](https://effect.website).

`ContactFromVCard` is one round-trip `Schema`: its `Encoded` side is vCard text and its `Type` side is a typed `Contact`. Decode with any `Schema.decode*`
function, encode with any `Schema.encode*` function. It is a pure library with no I/O and no runtime dependencies beyond `effect`.

## Features

- Decodes vCard 2.1, 3.0 and 4.0 content: folded lines, text escapes, structured values (`N`, `ADR`, `ORG`) and parameters (`TYPE`, `PREF`, `MEDIATYPE`)
- Encodes canonical vCard 4.0 with CRLF line endings and 75-octet line folding
- Keeps typed values: every email, phone, URL, IMPP, photo and address carries its `TYPE` values and `PREF` rank
- Reports every problem it finds as a standard `SchemaIssue`, with a line number, instead of stopping at the first one
- Composes `FN` from `N` when a legacy card has no display name

## Install

```sh
pnpm add @endevops/effect-vcard effect
```

`effect` `^4.1.0` is a peer dependency. Node.js 26 or newer is required.

## Quick start

```ts
import { ContactFromVCard } from '@endevops/effect-vcard';
import { Schema } from 'effect';

const text = ['BEGIN:VCARD', 'VERSION:4.0', 'FN:Ada Lovelace', 'N:Lovelace;Ada;;;', 'EMAIL;TYPE=work:ada@example.com', 'END:VCARD'].join('\r\n');

const contact = Schema.decodeSync(ContactFromVCard)(text);
// Contact { formattedName: 'Ada Lovelace', emails: [ContactEntry { value: 'ada@example.com', types: ['work'] }], ... }

const encoded = Schema.encodeSync(ContactFromVCard)(contact);
// 'BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada Lovelace\r\n...'
```

## The contact shape

```ts
class Contact extends Schema.Class<Contact>('Contact')({
  formattedName: Schema.String,
  name: Schema.optional(ContactName),
  nicknames: Schema.Array(Schema.String),
  organization: Schema.optional(Schema.String),
  department: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  role: Schema.optional(Schema.String),
  emails: Schema.Array(ContactEntry),
  phones: Schema.Array(ContactEntry),
  addresses: Schema.Array(ContactAddress),
  urls: Schema.Array(ContactEntry),
  impps: Schema.Array(ContactEntry),
  photos: Schema.Array(ContactPhoto),
  uid: Schema.optional(Schema.String),
  rev: Schema.optional(Schema.String),
  birthday: Schema.optional(Schema.String),
  note: Schema.optional(Schema.String),
}) {}
```

`ContactEntry` is `{ value, types, pref? }`; `ContactAddress` adds the seven structured `ADR` components to the same parameters; `ContactPhoto` adds
`mediaType`.

## What is and is not preserved

Decoding understands 2.1, 3.0 and 4.0 text. Legacy 2.1 encodings (quoted-printable, base64, `CHARSET`) are not decoded: the value is kept as written.
Properties outside the `Contact` model (`AGENT`, `X-*`, `GENDER`, ...) are ignored. Encoding always writes vCard 4.0, so a 3.0 input does not come back
as 3.0, and `PHOTO` payloads are written as they were read.

## License

MIT
