# @endevops/effect-codec-xml

A round-trip Effect Schema codec for XML. `toCodecXml(schema)` returns a
`Schema` whose `Encoded` is XML text, so `Schema.encodeSync` writes a document
and `Schema.decodeSync` reads one back, in the same way `Schema.toCodecJson` does
for JSON. There is no second call to a renderer or a parser at the call site.
`renderXml` and `parseXml` are the text layer underneath, and remain available
on their own.

```typescript
import { toCodecXml } from '@endevops/effect-codec-xml';
import { Schema } from 'effect';

const Book = Schema.Struct({ '@id': Schema.String, title: Schema.String, pages: Schema.Number, tag: Schema.Array(Schema.String) });

const codec = toCodecXml(Book, { rootName: 'book' });
const value = { '@id': '1', title: 'Dune', pages: 412, tag: ['sci-fi', 'classic'] };

Schema.encodeSync(codec)(value);
// => '<book id="1"><title>Dune</title><pages>412</pages><tag>sci-fi</tag><tag>classic</tag></book>'

Schema.decodeSync(codec)('<book id="1"><title>Dune</title><pages>412</pages><tag>sci-fi</tag><tag>classic</tag></book>');
// => { '@id': '1', title: 'Dune', pages: 412, tag: ['sci-fi', 'classic'] }
```

## Why this exists

Effect 4 ships `Schema.toEncoderXml`, and it is one-way: a value goes in, an XML
string comes out, and there is no way back. It also has no notion of an
attribute. A field named `@id` becomes an element called `<@id>` with its name
rewritten.

This package pairs Effect's own XML-value derivation, `Schema.toCodecStringTree`,
with a renderer and a parser, then wraps both in a codec whose encoded side is
the document text. The derivation is Effect's and stays Effect's; the codec adds
the text layer and the `@`/`#text` conventions.

## The mapping

An `XmlValue` is the plainest value that can hold a document: strings, arrays
and records. Two key conventions give it XML meaning:

| In the value            | In the document                       |
| ----------------------- | ------------------------------------- |
| a key starting with `@` | an attribute: `@xmlns` is `xmlns="…"` |
| the key `#text`         | the element's character data          |
| any other key           | a child element, named by the key     |
| an array                | the element repeated once per member  |
| a string                | character data                        |
| `undefined`             | nothing written at all                |

`@` is a good discriminator because it is not a legal XML name character, so an
`@`-prefixed key can never collide with an element name, and a field that _is_ a
legal element name is never mistaken for an attribute.

Two shapes are read from a document, and which one a field wants is the schema's
decision rather than the parser's:

- a text-only element reads as a bare string, so
  `Schema.Struct({ title: Schema.String })` matches `<title>Dune</title>`;
- an element that also carries attributes or children reads as a record, so
  `Schema.Struct({ '@id': Schema.String, '#text': Schema.String })` matches
  `<a id="1">hello</a>`.

Records a parse produces have no prototype (`Object.create(null)`), so an
element named `__proto__`, `constructor`, `toString` or any other
`Object.prototype` member is stored as an ordinary own key instead of reading
through an inherited member or rewriting the record's prototype. The renderer
treats such keys the same way in any record that carries them as own
properties, including a value built with `JSON.parse`. An object literal
cannot hold an own `__proto__` key, because writing `__proto__` in a literal
sets the prototype instead of creating the key.

A field that wants a plain value does not have to describe the attributes
themselves. Where the schema wants a scalar, a `#text` node is read on its own
and the other attributes are discarded, so
`Schema.Struct({ title: Schema.String })` also matches
`<title lang="en">Dune</title>` and yields `'Dune'`. An element that also
carries a child element there is refused instead, as an effect error: a plain
value has nowhere to put a child, and dropping one silently would lose a field
the document actually carried.

The same holds wherever a scalar sits: under a union, or under a repeated field,
which derives as a union of an array and `undefined`. Each branch is folded in
turn, so `Schema.Struct({ id: Schema.Literals(['E', 'S']) })` matches
`<id schemeID="UNCL5305">E</id>` inside either. The reverse also works: an
element the schema reads as a struct with an `xmlValue` field, reduced by the
parser to bare character data because it carries no attributes, has that string
put back under the value's key, so a nested price struct still reads
`<price>1.5</price>` instead of failing on the bare string.

## Namespaces

A schema describes a value in local names, so a namespace is an annotation on
the schema node that owns the element rather than part of the field name. Five
annotations, all accepted by `Schema.annotate`:

| Annotation     | Meaning                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------- |
| `xmlNamespace` | The element's namespace URI.                                                                  |
| `xmlPrefix`    | The wire prefix to write for it. Omit it to write the namespace as the default (`xmlns="…"`). |
| `xmlName`      | The wire local name, when it differs from the schema key.                                     |
| `xmlAttribute` | The field is an attribute, without the schema key carrying the `@` prefix.                    |
| `xmlValue`     | The field holds the element's character data, the `#text` value.                              |

`xmlName` renames one node, element or attribute, without touching the schema's
own name. The prefix still comes from `xmlPrefix`, so the name is a local name
and must not contain a colon. On the root schema it also names the root element,
unless the `rootName` option is given.

`xmlAttribute` is for a schema whose keys stay plain names: the field is written
as an attribute instead of a child element, and read back to the same key. It
composes with `xmlName` and with a namespace, but a namespaced attribute still
needs a prefix, because a default namespace does not apply to attributes.

`xmlValue` is for an element that carries both text and attributes or children:

```typescript
Schema.Struct({ '@currency': Schema.String, amount: Schema.String.annotate({ xmlValue: true }) });
// <price currency="USD">19.99</price>
```

Character data has no name and no namespace, so `xmlValue` cannot be combined
with `xmlAttribute`, `xmlName`, or `xmlNamespace`, and an element has room for
only one value field. Two sibling elements may each have their own.

The annotation is attached with `Schema.annotate`:

```typescript
import { toCodecXml } from '@endevops/effect-codec-xml';
import { Schema } from 'effect';

const SOAP = 'http://schemas.xmlsoap.org/soap/envelope/';
const AUTH = 'urn:auth';

const Envelope = Schema.Struct({
  Header: Schema.Struct({ Token: Schema.String.annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }).annotate({
    xmlNamespace: SOAP,
    xmlPrefix: 'soap',
  }),
  Body: Schema.Struct({ GetPrice: Schema.Struct({ item: Schema.String }).annotate({ xmlNamespace: 'urn:shop' }) }).annotate({
    xmlNamespace: SOAP,
    xmlPrefix: 'soap',
  }),
}).annotate({ xmlNamespace: SOAP, xmlPrefix: 'soap' });

const codec = toCodecXml(Envelope, { rootName: 'Envelope' });
const value = { Header: { Token: 'abc' }, Body: { GetPrice: { item: 'widget' } } };

Schema.encodeSync(codec)(value);
// => '<soap:Envelope xmlns:soap="…"><soap:Header><auth:Token xmlns:auth="urn:auth">abc</auth:Token></soap:Header><soap:Body><GetPrice xmlns="urn:shop"><item>widget</item></GetPrice></soap:Body></soap:Envelope>'

// A document that binds the same URI to another prefix decodes to the same value.
Schema.decodeSync(codec)(text.replaceAll('soap:', 's:').replace('xmlns:soap=', 'xmlns:s=')); // => value
```

The namespace of an element is inherited by its descendant elements, and an
attribute is in a namespace only when it is annotated itself, because a default
namespace does not apply to attributes. On encode, an element writes its
declaration where the prefix or default is not already in scope. On decode,
every name is resolved to its URI against the declarations the document
carries, so the document's choice of prefixes does not matter, and the
declaration attributes are dropped from the value.

Decoding is strict by default. The codec verifies the root element's name
and URI (the annotated URI for an annotated root, no namespace for one the
schema leaves unannotated), every field the schema annotates or inherits a
namespace for against the URI it resolves to — each member of a repeated
element against its own declarations — and that every prefix used is declared
in scope; a mismatch fails with a schema issue at the field's path, and
`parseXml` alone refuses an undeclared prefix in the same way. Two attributes
that resolve to the same expanded name (namespace URI and local name) are
refused however they are spelled (`a:id` and `b:id` bound to one URI), and
repeated elements are grouped by expanded name under the first spelling, in
document order, rather than collapsing to the last one. A field the schema
leaves unannotated carries no namespace constraint, and a root schema that
declares its own `@xmlns` field leaves the root element's namespace to the
value. Set `strict: false` in the `toCodecXml` or `parseXml` options to
restore the older lenient reading, where names resolve by local name
regardless of URI bindings, an undeclared prefix is kept as plain name
characters, and the root element's name is not checked. Lenient parsing is
only lenient at the text layer: a direct `parseXml(…, { strict: false })`
returns two attributes with the same expanded name under their distinct
written keys, but the codec still refuses two attributes that resolve to one
schema field even in lenient mode, because collapsing them would lose a
value.

Two limits:

- One local name can belong to only one namespace in one codec. Two fields with
  the same local name in different namespaces are rejected when the codec is
  built. Give them distinct local names.
- A root array cannot carry the root element's declaration, because `renderXml`
  wraps it in an element the codec does not build. Give the root a struct.

## API

| Export                                                         | What it does                                                                                                           |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `toCodecXml(schema, options?)`                                 | The codec. A `Schema` whose `Encoded` is XML text.                                                                     |
| `renderXml(value, options?)`                                   | An XML value tree to XML text. Returns an `Effect`.                                                                    |
| `parseXml(text, options?)`                                     | XML text to an XML value tree. Returns an `Effect`.                                                                    |
| `escapeText` / `escapeAttribute`                               | The escaping the renderer applies.                                                                                     |
| `resolveName`                                                  | Name repair for a render or parse.                                                                                     |
| `isXmlValue`                                                   | A runtime guard for the value model.                                                                                   |
| `XmlValueSchema`                                               | A `Schema` for an `XmlValue`, for a value from outside.                                                                |
| `XmlParseError`                                                | The failure a malformed document reports.                                                                              |
| `XmlRenderError`                                               | The failure a value that cannot be written reports.                                                                    |
| `EntityDecoder`                                                | The standalone entity-reference decoder port. `parseXml` reads character data with its own strict decoder (see below). |
| `isName` / `isNcName` / `isQName` / `isNmToken` / `isNmTokens` | The XML name validators, as plain synchronous predicates.                                                              |
| `sanitize`                                                     | Rewrites an illegal name into the nearest legal one.                                                                   |
| `validate`                                                     | Validates a name and reports why it failed, as an `Effect`.                                                            |
| `XmlError`                                                     | The failure `EntityDecoder` and `validate` report.                                                                     |

`toCodecXml` returns a `Schema`, so encoding and decoding are `Schema.encodeSync`
and `Schema.decodeSync` (or the `Effect` forms). Every other Schema operation,
including `Schema.toFormatter`, `Schema.toJsonSchemaDocument` and the guards,
applies to it unchanged. A failure in either direction arrives as a
document that will not parse or a value that will not write is reported with its
underlying XML message, alongside the schema mismatches Effect already reports.
The root element is named from the `rootName` option, then the schema's
`identifier` or `title` annotation, then `'root'`.

## Entity decoder and name validators

This package absorbed `@endevops/common-xml`, so the two primitives the text
layer reads documents with ship here rather than as a sibling dependency.

`EntityDecoder` expands the reference syntax XML inherits from HTML: `&name;`,
`&#NNN;`, `&#xHH;`. It applies expansion limits, registration hooks, and a
numeric-reference policy. It reports failures as `XmlError`, a tagged
error whose `reason` union is the one `Effect.catchReason` narrows on.

`parseXml` does not use it. The parser and the codec read character data with
a strict internal decoder that expands only the five predefined entities and
well-formed character references: digits only for decimal, a lowercase `x`
and hex digits only for hexadecimal, and a codepoint the requested XML
version permits (so `&#xFFFE;` fails in both versions, and `&#1;` fails under
1.0 but is legal under 1.1). The `xmlVersion` option wins over the document: a
declaration's version is validated (an unknown one fails), but it does not
change which version applies. Under 1.1 a literal U+0085 or U+2028 reads as a
newline, while the renderer writes those characters as references so they
survive a round trip. An unknown entity, a malformed reference and a
bare `&` are parse failures, as is a DOCTYPE when `rejectDoctype` is set; a
DOCTYPE is otherwise skipped unread, so a reference to an entity it declares
fails as unknown. The lenient port remains available for direct callers who
want its pinned behaviour. A parse failure carries at most the first 1,024
characters of the source in `XmlParseError.input`, marked `…[truncated]`
when longer, and a failed codec decode logs nothing.

The name validators are plain synchronous predicates (`isName`, `isNcName`,
`isQName`, `isNmToken`, `isNmTokens`), because a regex test cannot fail and the
renderer and parser call them per name in their hot loops. `sanitize` rewrites
an illegal name into the nearest legal one, and `validate` reports why a name
failed through an `Effect`.

```typescript
import { EntityDecoder, isQName, sanitize, validate } from '@endevops/effect-codec-xml';
import { Effect } from 'effect';

isQName('svg:circle'); // true
sanitize('not a name', 'ncName'); // 'not_a_name'
Effect.runSync(validate('1bad', 'qName')); // { valid: false, … }

const decoder = Effect.runSync(EntityDecoder.make({ limit: { maxTotalExpansions: 100 } }));
Effect.runSync(decoder.decode('caf&eacute; &#233;'));
```

The path matcher and the entity encoder that were part of `@endevops/common-xml`
did not come across: nothing in this package reaches them.

## Design notes

**The derivation is Effect's.** `toCodecXml` derives
`Schema.toCodecStringTree`, the same derivation `Schema.toEncoderXml` uses, and
runs it through this package's `renderXml` and `parseXml` on the two text
directions. Every schema feature Effect supports then works here without this
package re-implementing the walk over a schema AST: structs,
arrays, unions, records, recursion, refinements, branded types, transformations.
The round-trip specs exercise that.

**The shape is `toCodecJson`'s.** The value `toCodecXml` returns is a `Schema`:
`Type` is the source schema's `Type`, `Encoded` is XML text, the service
requirements are preserved, and it composes with the rest of Schema. There is no
wrapper object and no separate render or parse call at the call site. The two
text steps are still there underneath, and are exported on their own so a caller
that wants the value tree can take it: `renderXml` and `parseXml`. Both answer
with an `Effect`, so a value that will not write and a document that will not
read are typed failures, which the codec folds into the `SchemaIssue.Issue` a
schema is expected to report.

**Escaping is XML's, not HTML's.** The renderer writes the five XML predefined
entities and nothing else. The entity decoder's named tables are HTML's, so an
HTML name such as `&eacute;` is well-formed XML that no parser will resolve, and
the only names this package writes are the five XML predefines. The parser
refuses such a name rather than leaving it as literal text. A character
reference in an attribute value is still spelled as one where XML's whitespace
normalization would otherwise eat it: a literal newline in an attribute comes
back as a space unless it is written `&#10;`.

**Comments and processing instructions are markup, not data.** The parser skips
them, which is the default `XMLBuilder` behaviour, with one exception: the
target `xml` is reserved, so an `xml` instruction (in any letter case) anywhere
but the declaration at the very start of the document is a parse failure.
CDATA becomes character data, because that is what it is.

## Performance

`packages/benchmarks/bench/codec.bench.ts` measures this package alone, split by
layer so the cost of Effect's derivation and the cost of this package's renderer
are told apart. `packages/benchmarks/bench/comparison.bench.ts` measures it
against `fast-xml-builder` and the two parsers, and
`packages/benchmarks/bench/naming.bench.ts` measures the five name validators.
Run them from the workspace root after a build: `pnpm build && vp run bench`.

| Benchmark                   | Throughput |
| --------------------------- | ---------- |
| a 300-byte document, encode | ~198k/sec  |
| a 300-byte document, decode | ~49k/sec   |
| a 500-row document, encode  | ~2,200/sec |
| a 500-row document, decode  | ~420/sec   |
| 20,000 characters of text   | ~120k/sec  |

These are from a fresh run on the maintainer's machine (December 2026);
absolute figures move with the machine, and the 20,000-character row is the
one to compare across runs of the same code: with a per-character legality
scan in front of the escape pattern it measured ~1,700/sec, and with the
forbidden ranges folded into the pattern it measures the ~120k/sec above.

Four findings shaped the code, and all are measured rather than assumed:

- **Escaping was the whole cost of a large document.** The entity encoder that
  used to live here escaped by applying five sequential global replacements, one
  per character. A document with a single `&` in twenty thousand characters was
  therefore scanned five times over to change one byte, at 58µs for that one
  document. Escaping is now a single pattern scan to find the first character
  that needs replacing, then one pass to build the result. That is 7.6x faster
  for clean text and 28x faster for text with a character in it.
  `src/render.spec.ts` pins the fast path with explicit expectations. The
  forbidden-character ranges a wider legality scan used to check separately
  are folded into that same pattern: a match with no replacement to write is
  a forbidden character, refused on the spot, so clean text pays for one
  scan and nothing else.
- **Resolving a name is a regex test, not an `Effect`.** The validators used to
  return `Effect`s for pure questions, which left the renderer and the parser
  running an effect per distinct element and attribute name in every document.
  Running a runtime to read a boolean cost roughly 1µs per name, and a small
  document has about a dozen names. Name resolution was therefore most of what a
  serialize and a parse did. The merged package now exposes plain synchronous
  predicates (`isQName` and the rest, `sanitize`) with no `Effect` wrapper, and
  the renderer's namer and the parser's name cache call them directly.
  `resolveName` is the one exception: it is effectful because `'error'` mode
  rejects an illegal name, and a rejection is a failure rather than a value. It
  reports through the error channel like every other fallible step of a parse
  or a render. That accounts for most of the gain on a small document. The
  500-row document improves by a few percent because it asks the same handful of
  names, and the per-row work dominates there.
- **The codec adds no layer of its own.** `toCodecXml` derives
  `Schema.toCodecStringTree` and runs the tree through `renderXml`, so a value is
  encoded by Effect's parser and then rendered, with nothing wrapped around
  either. The codec also no longer carries an extra
  `Schema.toCodecArrayFromSingle` layer. Dropping it is part of why the table
  above is higher than the numbers this README quoted before: the
  single-element-array leniency is the caller's to compose now, and the plain
  codec does not pay for it on every array.
- **A small document is dominated by something this package does not own.** Of
  the ~9µs it takes to serialize one, roughly 2.5µs is Effect's
  `toCodecStringTree` derivation, which walks the schema on every call, and the
  rest is this package's renderer. The renderer and parser underneath run at
  roughly 2.5µs and 2.5µs on a flat document. A caller that serializes the same
  shape on every request should build the codec once and reuse it, which is the
  shape the API encourages.

The other things the benchmarks changed: one pass over a record's keys instead of
one per role a key can play, name resolution memoized per document rather than
per element, one object per parsed element instead of two, and the indent for
each depth built once per render rather than once per line.

### Tracing

`parseXml` opens a span named `XmlCodec.parseXml`, carrying the document length
as an attribute, so a slow parse in a trace can be attributed to the input that
caused it. It is the package's traced entry point; `renderXml` is an `Effect`
too but opens no span, and `toCodecXml` is a `Schema`, so tracing a schema
encode or decode is Effect's concern. Provide a `Tracer` to a program to collect
the span, as `src/tracing.spec.ts` does. The codec calls `parseXml` on the way
in, so the span is opened for a schema decode too. A failed parse is a typed
`XmlParseError` in the error channel, not a defect, so `catchTag`, `retry` and a
fallback all see it.

### Against the libraries on npm

`packages/benchmarks/bench/comparison.bench.ts` measures the same object through
this codec and through three npm libraries: `fast-xml-builder`, `fast-xml-parser`,
and `@nodable/flexible-xml-parser`. For the small order, which carries no
character either builder escapes differently, **`fast-xml-builder` produces
byte-identical output to this codec**, and the benchmark asserts that case, so
a change that breaks it fails the suite instead of quietly comparing different
work. No such assertion is made for the large-text case, where the two
builders differ on which characters in text they escape.

**Encoding**: one object to the same bytes:

| Document            | This codec | `fast-xml-builder` |
| ------------------- | ---------- | ------------------ |
| a small order       | 199,821/s  | 205,096/s (1.03x)  |
| 500 rows            | 2,326/s    | 1,185/s (0.51x)    |
| one large text node | 104,758/s  | 226,692/s (2.16x)  |

**Decoding**: one document to the same value:

| Document            | This codec | `@nodable/flexible-xml-parser` | `fast-xml-parser` |
| ------------------- | ---------- | ------------------------------ | ----------------- |
| a small order       | 47,041/s   | 96,597/s (2.05x)               | 59,985/s (1.28x)  |
| 500 rows            | 420/s      | 777/s (1.85x)                  | 421/s (1.00x)     |
| one large text node | 1,742/s    | 6,281/s (3.61x)                | 8,170/s (4.69x)   |

**A full round trip**, the number an application actually pays. Neither a
builder nor a parser can do both halves, so the last two rows are each ecosystem
doing the same work with two libraries and hand-joining them:

| Path                                                        | Throughput       |
| ----------------------------------------------------------- | ---------------- |
| this codec                                                  | 34,862/s         |
| npm `fast-xml-builder`, then npm `fast-xml-parser`          | 47,135/s (1.35x) |
| npm `fast-xml-builder`, then `@nodable/flexible-xml-parser` | 63,671/s (1.83x) |

**This codec reaches the parser and renderer directly.** It encodes and decodes
through `Schema.encodeSync` and `Schema.decodeSync`, with no runtime per call.
On this run it is not the fastest row: it does strictly more work than the npm
parsers, which do not validate the result against a schema, so the comparison
is directional rather than like-for-like.

Four caveats apply when reading those tables:

- **These are one machine's numbers, from one run.** Most rows carry a
  relative error under 2%, but a few (the large-text encoding rows, under
  parallel load) run far wider. Treat the ratios as the durable part and the
  absolute figures as a range.
- **This codec's decode does strictly more work.** It parses _and_ validates the
  result against the schema, coercing `"30"` to `30` and failing on a mismatch.
  The parsers only parse. On the 500-row document, parsing alone runs at
  482/s and the schema pass brings it to 420/s, so roughly an eighth of the
  decode time is validation the comparison rows do not pay.
- **The parsers do work this codec does not.** They coerce tag values through a
  value-parser pipeline: entity decoding, whitespace normalizing, boolean and
  number parsing, where a schema already decided the type. Both sides have work
  the other lacks, and both are busy.
- **Neither ecosystem is doing the whole job on its own.** A builder has no
  reader and a parser has no writer, so the round-trip table is the fair
  comparison and the single-direction tables are the diagnostic ones.

## Limitations

Each of these is a property of the format or of the underlying derivation rather
than something the codec can decide. Each has a spec in
`src/round-trip.spec.ts` that pins the behaviour, so none of them can change
quietly.

- **An empty element is ambiguous.** `<a/>` is empty character data, and there is
  no XML that says "an array with nothing in it" as against "a struct with no
  fields". An empty array of structs, an empty record, or a struct whose fields
  are all absent is written faithfully and cannot be read back. Reading it
  reports a schema failure rather than inventing a value. Settling it needs the
  schema at the field, which a plain `Schema` does not provide; a caller that
  knows the shape can map `''` to `{}` before decoding.
- **A one-member array is ambiguous.** `<a>x</a>` is one element, and it is
  equally a one-member array of that element; `<a id="1"><b>x</b></a>` is the
  same. Two or more members are unambiguous and do round-trip. A caller that
  wants the leniency composes Effect's `Schema.toCodecArrayFromSingle` on top of
  the codec, which reads a bare value back as an array of one.
- **A repaired name is a different name.** XML cannot spell `not a name`, so the
  renderer rewrites it and the document is well-formed. A schema that asks for
  the illegal name then has nothing to match, and reading it fails. A schema that
  uses the repaired name round-trips normally. Set `name: 'error'` to fail the
  render instead of rewriting.
- **Mixed content loses its order.** An element's `#text` is written before its
  children and read back as a single run, so `<p>a<b/>c</p>` reads as
  `{ b: '', '#text': 'ac' }`. Reading and re-rendering is stable from there on.
- **Whitespace at the edges of text is trimmed** unless `preserveWhitespace` is
  set. That lets a pretty-printed document read as the same value as an
  unindented one. Whitespace _inside_ a run is never touched.
- **`Schema.BigInt` is write-only.** Effect's `StringTree` derivation lowers one
  to its decimal text and has no way to raise it again.
- **Only the predefined entities exist.** The parser expands the five XML
  predefined entities and character references, and refuses everything else:
  an HTML name such as `&eacute;`, an entity a DOCTYPE internal subset
  declares, and a bare `&` are all parse failures. Write the character, or a
  reference to it, instead.
- **Namespace checking is strict unless `strict: false` is set.** Decoding
  verifies the root element and every annotated field's namespace URI, and
  refuses undeclared prefixes. A schema key spelled with its own undeclared
  prefix, such as `'soap:Envelope'` with no annotation, therefore encodes to
  a document strict decoding refuses, and so does a literal prefixed
  `rootName` such as `{ rootName: 'soap:r' }` with no declaration to bind it;
  pass `strict: false` to read such literal prefixed names back.

## Commands

```bash
vp -C packages/effect-xml-codec check           # format, lint, type-check
vp -C packages/effect-xml-codec test            # the suite
vp -C packages/effect-xml-codec pack            # build
pnpm build && vp run bench                      # the benchmarks, from the workspace root
```

Published tarballs ship `dist/` and the TypeScript sources under `src/` because the `development` export condition resolves to `./src/index.ts`; `*.spec.ts` suites and `*.oracle.property.test.ts` oracle suites are excluded from the published `files`. The `development` condition is declared in the source manifest for workspace and tooling resolution; `publishConfig` replaces `exports` in the published manifest, leaving it dist-only, and shipping `src/` is deliberate.

## License

MIT. See [LICENSE](./LICENSE).
