/**
 * @description This oracle owns the XML text layer and Schema codec in `packages/effect-xml-codec`, checked on the strings and values those calls
 * return. It owns `renderXml`, `parseXml`, `toCodecXml`, `sanitize`, and `EntityDecoder` in their source files.
 *
 * ```ts
 * Schema.encodeSync(codec)(value); // → XML text, and decoding it returns value
 * parseXml('<a x="p&#10;q">t</a>'); // → { '@x': 'p\nq', '#text': 't' }
 * parseXml('<a x="1" x="2"/>'); // → parse error: duplicate attribute
 * sanitize(':a', 'qName'); // → a string that passes isQName
 * ```
 *
 * The case that gets the promise wrong: two sibling fields whose wire names collide in different namespaces encode as one element, silently dropping
 * a value, instead of refusing to build.
 *
 * The shared parts are the canonical `XmlValue` model, the escaping tables in both directions, the name-production ranges, and namespace resolution
 * by parent, URI, and local name. Namespace decode is strict by default: it verifies the root element and every known field against the URI the
 * schema annotates, refuses undeclared prefixes and duplicate expanded names, and reads by local name alone only behind `strict: false`, a deliberate
 * change from the 2026-12-14 local-name decision for GitHub issue #8; encoding still writes the annotated prefixes and declarations.
 *
 * For every canonical value, parsing its rendering with whitespace preserved returns the same value. For every generated document, parsing follows
 * the independent model including line-end and attribute normalization, and a re-rendered value parses to itself. For every schema value in the
 * schema set, decode after encode returns the value, except one-member arrays at the text layer. For every namespace case, encoding writes the
 * planned prefixes, strict decoding returns the value under any prefix bound to the annotated URI and refuses a wrong root, a wrong URI, an
 * undeclared prefix, and duplicate expanded names, lenient decoding returns the value by local name, and a sibling wire-name collision across
 * namespaces is rejected at build. For every string and production, `sanitize` returns a string satisfying that production, leaves valid names
 * unchanged, and is idempotent. For every entity-decoder operation sequence, results and typed failures equal the independent decoder model.
 *
 * Limits: mixed-content ordering, empty elements, and one-member arrays are the documented ambiguities and sit outside the canonical domain.
 * Forbidden XML characters are strict: rendering them fails, and parsing them raw fails. Tracing spans are outside this file.
 */

import type { Observation } from '@tanstack/oracles';

import { differs, oracleProperty, pass } from '@tanstack/oracles';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import fc from 'fast-check';

import * as Xml from './index.ts';
import { checkRootName, decodeNamesChecked, namespacePlan } from './namespaces.ts';

let rngState = 20_261_214;
const rnd = (): number => {
  rngState = (rngState * 1_103_515_245 + 12_345) % 2_147_483_648;
  return rngState / 2_147_483_648;
};
const pickFrom = <T>(items: ReadonlyArray<T>): T => items[Math.floor(rnd() * items.length)]!;

const LEGAL_PIECES = [
  'hello',
  'a & b',
  '<tag>',
  '"quoted"',
  "'apos'",
  'café',
  '😀',
  'line1\nline2',
  'tab\tsep',
  'cr\rhere',
  'a]]>b',
  '--',
  '𝟙𝟚',
  '北京',
  'padded',
] as const;

const genLegalText = (): string => {
  const count = Math.floor(rnd() * 3);
  let text = '';
  for (let index = 0; index < count; index += 1) text += pickFrom(LEGAL_PIECES);
  return text;
};

const CHILD_NAMES = ['a', 'item', 'title', 'x-1', '_u', 'élement'] as const;
const ATTR_NAMES = ['id', 'class', 'data-x', 'lang'] as const;

type CanonicalValue = Xml.XmlValue;

const genArrayMember = (depth: number): CanonicalValue => (depth <= 0 || rnd() < 0.5 ? genLegalText() : genCanonicalRecord(depth));

const genCanonicalValue = (depth: number): CanonicalValue => {
  const roll = rnd();
  if (depth <= 0 || roll < 0.4) return genLegalText();
  if (roll < 0.52) {
    const count = 2 + Math.floor(rnd() * 2);
    return Array.from({ length: count }, () => genArrayMember(depth - 1));
  }
  return genCanonicalRecord(depth);
};

const genCanonicalRecord = (depth: number): Xml.XmlRecord => {
  const record: Record<string, Xml.XmlValue> = {};
  const attrCount = Math.floor(rnd() * 3);
  const usedAttrs = new Set<string>();
  for (let index = 0; index < attrCount; index += 1) {
    const name = pickFrom(ATTR_NAMES);
    if (usedAttrs.has(name)) continue;
    usedAttrs.add(name);
    record[`@${name}`] = genLegalText();
  }
  if (rnd() < 0.4) record['#text'] = genLegalText() || 'x';
  const childCount = 1 + Math.floor(rnd() * 3);
  const usedNames = new Set<string>();
  for (let index = 0; index < childCount; index += 1) {
    const name = pickFrom(CHILD_NAMES);
    if (usedNames.has(name)) continue;
    usedNames.add(name);
    record[name] = genCanonicalValue(depth - 1);
  }
  if (Object.keys(record).length === 0) record['a'] = genLegalText();
  return record;
};

const canonicalValues: Array<CanonicalValue> = [
  { a: 'one' },
  { '@id': '1', '#text': 'text', child: 'x' },
  { attrs: { '@x': 'a\nb\tc\rd', '#text': 'cr\rhere' } },
  { list: ['one', 'two', 'three'] },
  { nested: { inner: { deep: 'café 😀' } } },
];
for (let index = 0; index < 140; index += 1) canonicalValues.push(genCanonicalRecord(3));

const classifyCanonical = (value: CanonicalValue): ReadonlyArray<string> => {
  const states = new Set<string>();
  const walk = (current: CanonicalValue): void => {
    if (Array.isArray(current)) {
      states.add('has-array');
      for (const member of current) walk(member);
    } else if (typeof current === 'object' && current !== null) {
      for (const [key, entry] of Object.entries(current)) {
        if (key.startsWith('@')) states.add('has-attr');
        if (key === '#text') states.add('has-text');
        if (entry !== undefined) walk(entry);
      }
    }
  };
  walk(value);
  return [...states];
};

const runOutcome = (call: () => unknown): { ok: boolean; value?: unknown } => {
  try {
    return { ok: true, value: call() };
  } catch {
    return { ok: false };
  }
};

oracleProperty({
  id: 'text-round-trip',
  law: {
    statement: 'For every canonical XmlValue, parseXml(renderXml(value), preserveWhitespace: true) returns the same value.',
    authority:
      'packages/effect-xml-codec/README.md:3 the round-trip codec promise; README.md:397 the documented ambiguities bounding the canonical domain. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: forbidden XML characters fail rendering instead of writing raw.',
    limits:
      'Canonical domain excludes empty records as field values, empty and one-member arrays, undefined fields, forbidden characters, and names carrying a prefix the record does not declare; mixed-content text association is preserved, ordering is not.',
  },
  histories: { enumerated: canonicalValues.map(value => ({ value })), states: ['has-attr', 'has-text', 'has-array'] },
  label: history => `canonical-${canonicalValues.indexOf(history.value)}`,
  model: history => history.value,
  reached: history => classifyCanonical(history.value),
  driver: (history, observe) => {
    const rendered = runOutcome(() => Effect.runSync(Xml.renderXml(history.value)));
    if (!rendered.ok) {
      observe('parsed', 'render-threw');
      return;
    }
    const parsed = runOutcome(() => Effect.runSync(Xml.parseXml(String(rendered.value), { preserveWhitespace: true })));
    observe('parsed', parsed.ok ? parsed.value : 'parse-threw');
  },
  check: (_history, observations, expected) => differs('parsed', 'text-round-trip', observedValueOf(observations, 'parsed'), expected) ?? pass,
  calibrations: [
    {
      name: 'wrong-value',
      law: 'text-round-trip',
      history: { enumerated: 1 },
      corrupt: trace => trace.map(observation => (observation.checkpoint === 'parsed' ? { ...observation, value: { wrong: true } } : observation)),
    },
  ],
  owns: ['src/render.ts#renderXml', 'src/parse.ts#parseXml'],
});

const observedValueOf = (observations: ReadonlyArray<Observation>, checkpoint: string): unknown =>
  observations.find(observation => observation.checkpoint === checkpoint)?.value;

interface ParseCase {
  readonly doc: string;
  readonly expected: { readonly ok: boolean; readonly value?: Xml.XmlValue };
  readonly tag: string;
}

const PARSE_CASES: ReadonlyArray<ParseCase> = [
  { doc: '<a>x</a>', expected: { ok: true, value: 'x' }, tag: 'simple' },
  { doc: '<a><!-- hi --><b>x</b></a>', expected: { ok: true, value: { b: 'x' } }, tag: 'comment' },
  { doc: '<a><?pi data?><b>x</b></a>', expected: { ok: true, value: { b: 'x' } }, tag: 'pi' },
  { doc: '<a><![CDATA[x <y> & z]]></a>', expected: { ok: true, value: 'x <y> & z' }, tag: 'cdata' },
  { doc: '<a>pre<![CDATA[mid]]>post</a>', expected: { ok: true, value: 'premidpost' }, tag: 'cdata' },
  { doc: '<!DOCTYPE a><a>x</a>', expected: { ok: true, value: 'x' }, tag: 'doctype' },
  { doc: '<!DOCTYPE a [<!ENTITY e "hi">]><a>&e;</a>', expected: { ok: false }, tag: 'doctype' },
  { doc: '<!DOCTYPE a [<!ENTITY x "]>">]><a>ok</a>', expected: { ok: true, value: 'ok' }, tag: 'doctype' },
  { doc: '<a>ok</a><!DOCTYPE a>', expected: { ok: false }, tag: 'doctype' },
  { doc: '<a>&lt;&gt;&amp;&quot;&apos;</a>', expected: { ok: true, value: '<>&"\'' }, tag: 'charref' },
  { doc: '<a>&#65;&#x42;</a>', expected: { ok: true, value: 'AB' }, tag: 'charref' },
  { doc: '<a>&#X43;</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>&#xFFFE;</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>&#1;</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>&#x85;</a>', expected: { ok: true, value: '\u0085' }, tag: 'charref' },
  { doc: '<a>&# 41;</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>&toString;</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>&constructor;</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>&__proto__;</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>&hasOwnProperty;</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>&valueOf;</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>x\u0085y</a>', expected: { ok: true, value: 'x\u0085y' }, tag: 'charref' },
  { doc: '<a>&nosuch;</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>a & b</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a>&amp</a>', expected: { ok: false }, tag: 'charref' },
  { doc: '<a x="p\nq">t</a>', expected: { ok: true, value: { '@x': 'p q', '#text': 't' } }, tag: 'attr-normalize' },
  { doc: '<a x="p\tq">t</a>', expected: { ok: true, value: { '@x': 'p q', '#text': 't' } }, tag: 'attr-normalize' },
  { doc: '<a x="p&#10;q">t</a>', expected: { ok: true, value: { '@x': 'p\nq', '#text': 't' } }, tag: 'attr-normalize' },
  { doc: '<a x="p&#9;q">t</a>', expected: { ok: true, value: { '@x': 'p\tq', '#text': 't' } }, tag: 'attr-normalize' },
  { doc: '<a>p\r\nq</a>', expected: { ok: true, value: 'p\nq' }, tag: 'line-normalize' },
  { doc: '<a>p\rq</a>', expected: { ok: true, value: 'p\nq' }, tag: 'line-normalize' },
  { doc: '<a>p\nq</a>', expected: { ok: true, value: 'p\nq' }, tag: 'line-normalize' },
  { doc: '<a x="p\rq">t</a>', expected: { ok: true, value: { '@x': 'p q', '#text': 't' } }, tag: 'attr-normalize' },
  { doc: '<a x="1" x="2"/>', expected: { ok: false }, tag: 'dup-attr' },
  { doc: '<r><q:a>x</q:a></r>', expected: { ok: false }, tag: 'undeclared-prefix' },
  { doc: '<r q:id="1"/>', expected: { ok: false }, tag: 'undeclared-prefix' },
  { doc: '<a xmlns:p="urn:1" xmlns:q="urn:1" p:x="1" q:x="2"/>', expected: { ok: false }, tag: 'dup-expanded-attr' },
  { doc: '<a>\u0000</a>', expected: { ok: false }, tag: 'forbidden' },
  { doc: '<a>\uD800x</a>', expected: { ok: false }, tag: 'forbidden' },
  { doc: '<a>\uFFFE</a>', expected: { ok: false }, tag: 'forbidden' },
  { doc: '<a><b></a>', expected: { ok: false }, tag: 'malformed' },
  { doc: '<a/><b/>', expected: { ok: false }, tag: 'malformed' },
  { doc: '<a/>junk', expected: { ok: false }, tag: 'malformed' },
  { doc: '', expected: { ok: false }, tag: 'malformed' },
  { doc: '   \n ', expected: { ok: false }, tag: 'malformed' },
  { doc: '<a><b>one</b><b>two</b></a>', expected: { ok: true, value: { b: ['one', 'two'] } }, tag: 'repeated' },
  { doc: '<a>pre<b>x</b>post</a>', expected: { ok: true, value: { b: 'x', '#text': 'prepost' } }, tag: 'mixed' },
  { doc: '<p:b xmlns:p="urn:1">t</p:b>', expected: { ok: true, value: { '@xmlns:p': 'urn:1', '#text': 't' } }, tag: 'ns-literal' },
];

oracleProperty({
  id: 'parse-model',
  law: {
    statement:
      'For every generated document, parseXml returns the model value or a typed parse failure, with line-end normalization to LF, literal attribute whitespace normalized to space, duplicate attributes, an undeclared namespace prefix in strict mode, two attributes with the same expanded name, and raw forbidden characters rejected, only the five predefined entities and well-formed character references for permitted codepoints expanded, and re-parsing a rendering stable.',
    authority:
      'Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: spec normalization for line ends, attribute whitespace, duplicate attributes, and raw forbidden characters. Character data handling per README.md:252 comments and instructions are markup, CDATA is character data. GitHub issue 13 (Endevops/effect): entity and character references on the parse path are strict, so an unknown entity, a malformed reference, a bare &, and a reference to a codepoint the XML version forbids are parse failures.',
    limits: 'DTD internal entities are not read, so a reference to one fails as an unknown entity.',
  },
  histories: { enumerated: PARSE_CASES, states: ['parse-ok', 'parse-error'] },
  label: history => `${history.tag}-${PARSE_CASES.indexOf(history)}`,
  model: history => ({ first: history.expected, second: history.expected }),
  reached: history => [history.expected.ok ? 'parse-ok' : 'parse-error'],
  driver: (history, observe) => {
    const first = runOutcome(() => Effect.runSync(Xml.parseXml(history.doc, { preserveWhitespace: true })));
    if (!first.ok) {
      observe('parsed', { first: { ok: false }, second: { ok: false } });
      return;
    }
    const rendered = runOutcome(() => Effect.runSync(Xml.renderXml(first.value as Xml.XmlValue)));
    const second = rendered.ok ? runOutcome(() => Effect.runSync(Xml.parseXml(String(rendered.value), { preserveWhitespace: true }))) : { ok: false };
    observe('parsed', { first: { ok: true, value: first.value }, second: second.ok ? { ok: true, value: second.value } : { ok: false } });
  },
  check: (_history, observations, expected) => differs('parsed', 'parse-model', observedValueOf(observations, 'parsed'), expected) ?? pass,
  calibrations: [
    {
      name: 'wrong-parse',
      law: 'parse-model',
      history: { enumerated: 0 },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'parsed'
            ? { ...observation, value: { first: { ok: true, value: 'bogus' }, second: { ok: true, value: 'bogus' } } }
            : observation
        ),
    },
  ],
  owns: ['src/parse.ts#parseXml', 'src/render.ts#renderXml'],
});

const BookSchema = Schema.Struct({ '@id': Schema.String, title: Schema.String, pages: Schema.Number, tag: Schema.Array(Schema.String) });
const PriceSchema = Schema.Struct({ '@currency': Schema.String, amount: Schema.String.annotate({ xmlValue: true }) });
const OrderSchema = Schema.Struct({ id: Schema.String, price: PriceSchema, note: Schema.optional(Schema.String) });
const RenamedSchema = Schema.Struct({
  userId: Schema.String.annotate({ xmlAttribute: true, xmlName: 'id' }),
  displayName: Schema.String.annotate({ xmlName: 'name' }),
});
const OptionalSchema = Schema.Struct({ a: Schema.optional(Schema.String), b: Schema.String, c: Schema.optional(Schema.Number) });
const LiteralSchema = Schema.Struct({ kind: Schema.Literals(['E', 'S']) });
const RecordSchema = Schema.Struct({ attrs: Schema.Record(Schema.String, Schema.String) });
const SOAP_URI = 'http://schemas.xmlsoap.org/soap/envelope/';
const EnvelopeSchema = Schema.Struct({
  Header: Schema.Struct({ Token: Schema.String.annotate({ xmlNamespace: 'urn:auth', xmlPrefix: 'auth' }) }).annotate({
    xmlNamespace: SOAP_URI,
    xmlPrefix: 'soap',
  }),
  Body: Schema.Struct({ GetPrice: Schema.Struct({ item: Schema.String }).annotate({ xmlNamespace: 'urn:shop' }) }).annotate({
    xmlNamespace: SOAP_URI,
    xmlPrefix: 'soap',
  }),
}).annotate({ xmlNamespace: SOAP_URI, xmlPrefix: 'soap' });

// Factories, not codecs: building one inside a driver run means a codec
// construction failure is that history's observed outcome, not a load failure
// that hides which history was owed what.
const SCHEMA_CODECS = [
  () => Xml.toCodecXml(BookSchema, { rootName: 'book' }),
  () => Xml.toCodecXml(OrderSchema, { rootName: 'order' }),
  () => Xml.toCodecXml(RenamedSchema, { rootName: 'user' }),
  () => Xml.toCodecXml(OptionalSchema, { rootName: 'o' }),
  () => Xml.toCodecXml(LiteralSchema, { rootName: 'l' }),
  () => Xml.toCodecXml(RecordSchema, { rootName: 'r' }),
  () => Xml.toCodecXml(EnvelopeSchema, { rootName: 'Envelope' }),
] as const;

const genSchemaValue = (schemaIndex: number): unknown => {
  const text = genLegalText() || 'x';
  const count = pickFrom([0, 2, 3] as const);
  switch (schemaIndex % SCHEMA_CODECS.length) {
    case 0:
      return { '@id': text, pages: Math.floor(rnd() * 1000), tag: Array.from({ length: count }, () => genLegalText()), title: text };
    case 1: {
      const order: Record<string, unknown> = { id: text, price: { '@currency': 'USD', amount: String(Math.floor(rnd() * 100)) } };
      if (rnd() < 0.5) order['note'] = genLegalText();
      return order;
    }
    case 2:
      return { displayName: text, userId: text };
    case 3: {
      const value: Record<string, unknown> = { b: text };
      if (rnd() < 0.5) value['a'] = genLegalText();
      if (rnd() < 0.5) value['c'] = Math.floor(rnd() * 100);
      return value;
    }
    case 4:
      return { kind: pickFrom(['E', 'S'] as const) };
    case 5: {
      const attrs: Record<string, string> = {};
      const n = 1 + Math.floor(rnd() * 2);
      for (let index = 0; index < n; index += 1) attrs[`k${index}`] = genLegalText();
      return { attrs };
    }
    default:
      return { Body: { GetPrice: { item: text } }, Header: { Token: text } };
  }
};

interface SchemaRoundTripHistory {
  readonly schemaIndex: number;
  readonly value: unknown;
}

const schemaHistories: Array<SchemaRoundTripHistory> = [];
for (let schemaIndex = 0; schemaIndex < SCHEMA_CODECS.length; schemaIndex += 1) {
  for (let index = 0; index < 12; index += 1) schemaHistories.push({ schemaIndex, value: genSchemaValue(schemaIndex) });
}

const encodeWith = (schemaIndex: number, value: unknown): string => {
  switch (schemaIndex) {
    case 0:
      return Schema.encodeSync(SCHEMA_CODECS[0]!())(value as typeof BookSchema.Type);
    case 1:
      return Schema.encodeSync(SCHEMA_CODECS[1]!())(value as typeof OrderSchema.Type);
    case 2:
      return Schema.encodeSync(SCHEMA_CODECS[2]!())(value as typeof RenamedSchema.Type);
    case 3:
      return Schema.encodeSync(SCHEMA_CODECS[3]!())(value as typeof OptionalSchema.Type);
    case 4:
      return Schema.encodeSync(SCHEMA_CODECS[4]!())(value as typeof LiteralSchema.Type);
    case 5:
      return Schema.encodeSync(SCHEMA_CODECS[5]!())(value as typeof RecordSchema.Type);
    default:
      return Schema.encodeSync(SCHEMA_CODECS[6]!())(value as typeof EnvelopeSchema.Type);
  }
};

const decodeWith = (schemaIndex: number, text: string): unknown => {
  switch (schemaIndex) {
    case 0:
      return Schema.decodeSync(SCHEMA_CODECS[0]!())(text);
    case 1:
      return Schema.decodeSync(SCHEMA_CODECS[1]!())(text);
    case 2:
      return Schema.decodeSync(SCHEMA_CODECS[2]!())(text);
    case 3:
      return Schema.decodeSync(SCHEMA_CODECS[3]!())(text);
    case 4:
      return Schema.decodeSync(SCHEMA_CODECS[4]!())(text);
    case 5:
      return Schema.decodeSync(SCHEMA_CODECS[5]!())(text);
    default:
      return Schema.decodeSync(SCHEMA_CODECS[6]!())(text);
  }
};

oracleProperty({
  id: 'schema-round-trip',
  law: {
    statement: 'For every generated value of the schema set, decoding the encoding with toCodecXml returns the same value.',
    authority:
      'packages/effect-xml-codec/README.md:3 encodeSync writes a document and decodeSync reads one back as with toCodecJson; README.md:404 one-member arrays are the documented ambiguity outside this domain.',
    limits: 'One-member arrays are excluded as the documented ambiguity; values are generated per schema rather than over arbitrary schemas.',
  },
  histories: { enumerated: schemaHistories, states: ['schema-ok'] },
  label: history => `schema-${history.schemaIndex}`,
  model: history => history.value,
  reached: () => ['schema-ok'],
  driver: (history, observe) => {
    const encoded = runOutcome(() => encodeWith(history.schemaIndex, history.value));
    if (!encoded.ok) {
      observe('decoded', 'encode-threw');
      return;
    }
    const decoded = runOutcome(() => decodeWith(history.schemaIndex, String(encoded.value)));
    observe('decoded', decoded.ok ? decoded.value : 'decode-threw');
  },
  check: (_history, observations, expected) => differs('decoded', 'schema-round-trip', observedValueOf(observations, 'decoded'), expected) ?? pass,
  calibrations: [
    {
      name: 'wrong-decoded',
      law: 'schema-round-trip',
      history: { enumerated: 0 },
      corrupt: trace => trace.map(observation => (observation.checkpoint === 'decoded' ? { ...observation, value: { wrong: true } } : observation)),
    },
  ],
  owns: ['src/codec.ts#toCodecXml'],
});

const DupSiblingSchema = Schema.Struct({
  a: Schema.String.annotate({ xmlNamespace: 'urn:1' }),
  b: Schema.String.annotate({ xmlNamespace: 'urn:2', xmlName: 'a' }),
});
const NestedDupSchema = Schema.Struct({
  a: Schema.Struct({ title: Schema.String.annotate({ xmlNamespace: 'urn:auth', xmlPrefix: 'auth' }) }),
  b: Schema.Struct({ title: Schema.String.annotate({ xmlNamespace: 'urn:shop', xmlPrefix: 'shop' }) }),
});
const AttrNsSchema = Schema.Struct({ '@id': Schema.String.annotate({ xmlNamespace: 'urn:id', xmlPrefix: 'i' }), title: Schema.String });

type NsCase =
  | { readonly kind: 'build-rejected'; readonly schemaIndex: number }
  | { readonly expected: unknown; readonly kind: 'decode-doc'; readonly schemaIndex: number; readonly doc: string; readonly strict?: boolean | undefined }
  | { readonly kind: 'decode-rejected'; readonly schemaIndex: number; readonly doc: string }
  | { readonly expected: unknown; readonly kind: 'direct-decode'; readonly schemaIndex: number; readonly value?: unknown }
  | { readonly actualName: string; readonly expected: unknown; readonly expectedName: string; readonly kind: 'direct-root'; readonly schemaIndex: number; readonly withDecl: boolean }
  | { readonly expected: unknown; readonly kind: 'plan'; readonly schemaIndex: number }
  | { readonly kind: 'roundtrip'; readonly schemaIndex: number; readonly value: unknown };

interface XmlNode {
  readonly child?: XmlNode | undefined;
  readonly value: string;
}
const RecursiveSchema: Schema.Schema<XmlNode> = Schema.suspend(() =>
  Schema.Struct({ child: Schema.optional(RecursiveSchema), value: Schema.String })
);
const UnionSchema = Schema.Struct({
  item: Schema.Union(
    [
      Schema.Struct({ id: Schema.Literals(['x', 'y']), kind: Schema.Literal('allowance') }),
      Schema.Struct({ id: Schema.Literals(['x', 'y']), kind: Schema.Literal('charge') }),
    ],
    { mode: 'oneOf' }
  ),
});
const ArrayXmlNameSchema = Schema.Struct({
  items: Schema.Array(Schema.Struct({ v: Schema.String })).annotate({ xmlName: 'Item', xmlNamespace: 'urn:i', xmlPrefix: 'i' }),
});
const InheritedSchema = Schema.Struct({ child: Schema.Struct({ v: Schema.String }) }).annotate({ xmlNamespace: 'urn:root' });
const DefaultArraySchema = Schema.Struct({ item: Schema.Array(Schema.String).annotate({ xmlNamespace: 'urn:items' }) });
const KeyAnnotationsSchema = Schema.Struct({
  mimeType: Schema.String.pipe(Schema.annotateKey({ xmlName: 'mime-type' })),
  version: Schema.String.pipe(Schema.annotateKey({ xmlAttribute: true })),
});

const NS_SCHEMAS = [
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(EnvelopeSchema, { rootName: 'Envelope', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(RenamedSchema, { rootName: 'user', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(DupSiblingSchema, { rootName: 'root', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(NestedDupSchema, { rootName: 'root', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(AttrNsSchema, { rootName: 'doc', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(UnionSchema, { rootName: 'root', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(RecursiveSchema, { rootName: 'node', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(ArrayXmlNameSchema, { rootName: 'root', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(InheritedSchema, { rootName: 'root', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(KeyAnnotationsSchema, { rootName: 'root', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(DefaultArraySchema, { rootName: 'root', ...options }),
  (options?: Xml.XmlCodecOptions) =>
    Xml.toCodecXml(Schema.Struct({ '@xmlns': Schema.String, a: Schema.optional(Schema.String) }), { rootName: 'r', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(Schema.Record(Schema.String, Schema.String), { rootName: 'r', ...options }),
  (options?: Xml.XmlCodecOptions) => Xml.toCodecXml(Schema.String, { rootName: 'r', ...options }),
] as const;

// Schemas read directly through the plan and checked-decode entry points, for
// the behaviours no document history can reach (a planned key's shape, an
// absent value, a root value that is an array).
const DIRECT_PLAN_SCHEMAS = [
  Schema.Struct({ a: Schema.String.annotate({ xmlNamespace: 'urn:x' }) }),
  Schema.Struct({ '@xmlns': Schema.String, a: Schema.optional(Schema.String) }),
] as const;

const ENVELOPE_VALUE = { Body: { GetPrice: { item: 'widget' } }, Header: { Token: 'abc' } };
const NS_CASES: ReadonlyArray<NsCase> = [
  { kind: 'roundtrip', schemaIndex: 0, value: ENVELOPE_VALUE },
  {
    doc: '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Header><a:Token xmlns:a="urn:auth">abc</a:Token></s:Header><s:Body><GetPrice xmlns="urn:shop"><item>widget</item></GetPrice></s:Body></s:Envelope>',
    expected: ENVELOPE_VALUE,
    kind: 'decode-doc',
    schemaIndex: 0,
  },
  {
    doc: '<x:Envelope xmlns:x="http://schemas.xmlsoap.org/soap/envelope/"><x:Header><x:Token xmlns:x="urn:auth">abc</x:Token></x:Header><x:Body xmlns:x="http://schemas.xmlsoap.org/soap/envelope/"><GetPrice xmlns="urn:shop"><item>widget</item></GetPrice></x:Body></x:Envelope>',
    expected: ENVELOPE_VALUE,
    kind: 'decode-doc',
    schemaIndex: 0,
  },
  {
    doc: '<Envelope><Header><Token>abc</Token></Header><Body><GetPrice><item>widget</item></GetPrice></Body></Envelope>',
    kind: 'decode-rejected',
    schemaIndex: 0,
  },
  {
    doc: '<Envelope><Header><Token>abc</Token></Header><Body><GetPrice><item>widget</item></GetPrice></Body></Envelope>',
    expected: ENVELOPE_VALUE,
    kind: 'decode-doc',
    schemaIndex: 0,
    strict: false,
  },
  {
    doc: '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Header><a:Token xmlns:a="urn:other">abc</a:Token></s:Header><s:Body><GetPrice xmlns="urn:shop"><item>widget</item></GetPrice></s:Body></s:Envelope>',
    kind: 'decode-rejected',
    schemaIndex: 0,
  },
  {
    doc: '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Header><a:Token xmlns:a="urn:other">abc</a:Token></s:Header><s:Body><GetPrice xmlns="urn:shop"><item>widget</item></GetPrice></s:Body></s:Envelope>',
    expected: ENVELOPE_VALUE,
    kind: 'decode-doc',
    schemaIndex: 0,
    strict: false,
  },
  {
    doc: '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Header><a:Token>abc</a:Token></s:Header><s:Body><GetPrice xmlns="urn:shop"><item>widget</item></GetPrice></s:Body></s:Envelope>',
    kind: 'decode-rejected',
    schemaIndex: 0,
  },
  {
    doc: '<s:Wrong xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Header><a:Token xmlns:a="urn:auth">abc</a:Token></s:Header><s:Body><GetPrice xmlns="urn:shop"><item>widget</item></GetPrice></s:Body></s:Wrong>',
    kind: 'decode-rejected',
    schemaIndex: 0,
  },
  {
    doc: '<s:Envelope xmlns:s="urn:other"><s:Header><a:Token xmlns:a="urn:auth">abc</a:Token></s:Header><s:Body><GetPrice xmlns="urn:shop"><item>widget</item></GetPrice></s:Body></s:Envelope>',
    kind: 'decode-rejected',
    schemaIndex: 0,
  },
  {
    doc: '<doc xmlns:a="urn:id" xmlns:b="urn:id" a:id="1" b:id="2"><title>T</title></doc>',
    kind: 'decode-rejected',
    schemaIndex: 4,
  },
  {
    doc: '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Header><a:Token xmlns:a="urn:auth">abc</a:Token></s:Header><t:Header xmlns:t="http://schemas.xmlsoap.org/soap/envelope/"><a:Token xmlns:a="urn:auth">def</a:Token></t:Header><s:Body><GetPrice xmlns="urn:shop"><item>widget</item></GetPrice></s:Body></s:Envelope>',
    kind: 'decode-rejected',
    schemaIndex: 0,
  },
  { kind: 'roundtrip', schemaIndex: 1, value: { displayName: 'Ada', userId: '7' } },
  { kind: 'build-rejected', schemaIndex: 2 },
  { kind: 'roundtrip', schemaIndex: 3, value: { a: { title: 'x' }, b: { title: 'y' } } },
  { kind: 'roundtrip', schemaIndex: 4, value: { '@id': '9', title: 'T' } },
  { kind: 'roundtrip', schemaIndex: 5, value: { item: { id: 'x', kind: 'allowance' } } },
  { kind: 'roundtrip', schemaIndex: 5, value: { item: { id: 'y', kind: 'charge' } } },
  { kind: 'roundtrip', schemaIndex: 6, value: { child: { value: 'b' }, value: 'a' } },
  { kind: 'roundtrip', schemaIndex: 7, value: { items: [{ v: 'one' }] } },
  { kind: 'roundtrip', schemaIndex: 7, value: { items: [{ v: 'one' }, { v: 'two' }] } },
  { doc: '<root><i:Item xmlns:i="urn:i"><i:v>one</i:v></i:Item></root>', expected: { items: [{ v: 'one' }] }, kind: 'decode-doc', schemaIndex: 7 },
  {
    doc: '<root><i:Item xmlns:i="urn:i" xmlns:j="urn:other"><j:v>one</j:v></i:Item><i:Item xmlns:i="urn:i"><i:v>two</i:v></i:Item></root>',
    kind: 'decode-rejected',
    schemaIndex: 7,
  },
  { kind: 'roundtrip', schemaIndex: 8, value: { child: { v: 'x' } } },
  { doc: '<root xmlns="urn:root"><child><v>x</v></child></root>', expected: { child: { v: 'x' } }, kind: 'decode-doc', schemaIndex: 8 },
  { doc: '<root xmlns="urn:foreign"><child><v>x</v></child></root>', kind: 'decode-rejected', schemaIndex: 8 },
  { doc: '<root><child><v>x</v></child></root>', kind: 'decode-rejected', schemaIndex: 8 },
  {
    doc: '<root xmlns="urn:foreign"><child><v>x</v></child></root>',
    expected: { child: { v: 'x' } },
    kind: 'decode-doc',
    schemaIndex: 8,
    strict: false,
  },
  {
    doc: '<p:user xmlns:p="urn:foreign" id="7"><name>Ada</name></p:user>',
    kind: 'decode-rejected',
    schemaIndex: 1,
  },
  {
    doc: '<root><i:Item xmlns:i="urn:i"><i:v>one</i:v></i:Item><i:Item xmlns:i="urn:other"><i:v>two</i:v></i:Item></root>',
    kind: 'decode-rejected',
    schemaIndex: 7,
  },
  { kind: 'roundtrip', schemaIndex: 10, value: { item: ['1', '2'] } },
  {
    doc: '<root><item xmlns="urn:items">1</item><item xmlns="urn:other">2</item></root>',
    kind: 'decode-rejected',
    schemaIndex: 10,
  },
  {
    doc: '<root><item xmlns="urn:items">1</item><item xmlns="">2</item></root>',
    kind: 'decode-rejected',
    schemaIndex: 10,
  },
  {
    doc: '<root><a:item xmlns:a="urn:items">1</a:item><b:item xmlns:b="urn:items">2</b:item><a:item xmlns:a="urn:items">3</a:item></root>',
    expected: { item: ['1', '2', '3'] },
    kind: 'decode-doc',
    schemaIndex: 10,
  },
  { kind: 'roundtrip', schemaIndex: 9, value: { mimeType: 'text/plain', version: '1' } },
  { kind: 'roundtrip', schemaIndex: 11, value: { '@xmlns': 'urn:books', a: 'x' } },
  { kind: 'roundtrip', schemaIndex: 12, value: { '@xmlns': 'urn:x', a: '1' } },
  { kind: 'roundtrip', schemaIndex: 13, value: 'hello' },
  { expected: { resolvedA: 'a', rootAllowsAnyNamespace: false }, kind: 'plan', schemaIndex: 0 },
  { expected: { resolvedA: null, rootAllowsAnyNamespace: true }, kind: 'plan', schemaIndex: 1 },
  { expected: undefined, kind: 'direct-decode', schemaIndex: 0 },
  { expected: 'failed', kind: 'direct-decode', schemaIndex: 0, value: [{ '@xmlns:q': 'urn:other', 'q:a': 'v' }] },
  { actualName: 'r', expected: 'ok', expectedName: 'r', kind: 'direct-root', schemaIndex: 0, withDecl: true },
  {
    actualName: 'Wrong',
    expected: { message: 'Expected root element "Envelope", but found "Wrong"', path: [] },
    expectedName: 'Envelope',
    kind: 'direct-root',
    schemaIndex: 0,
    withDecl: false,
  },
];

const encodeUnknown = Schema.encodeSync as unknown as (schema: unknown) => (value: unknown) => string;
const decodeUnknown = Schema.decodeSync as unknown as (schema: unknown) => (text: string) => unknown;

const nsEncode = (schemaIndex: number, value: unknown): string => {
  const codec = NS_SCHEMAS[schemaIndex]!();
  return encodeUnknown(codec)(value);
};

const nsDecode = (schemaIndex: number, text: string, strict?: boolean | undefined): unknown => {
  const codec = NS_SCHEMAS[schemaIndex]!(strict === false ? { strict: false } : undefined);
  return decodeUnknown(codec)(text);
};

oracleProperty({
  id: 'namespace-resolution',
  law: {
    statement:
      'For every namespace case, encoding writes the planned prefixes, strict decoding returns the value under any prefix bound to the annotated URI and refuses a wrong root name or URI, a wrong field URI, an undeclared prefix, and duplicate expanded attribute or element names, lenient decoding with strict off returns the value by local name, and building a codec whose sibling fields collide on one wire local name in different namespaces is rejected.',
    authority:
      'packages/effect-xml-codec/README.md:158 one local name belongs to one namespace per codec and sibling collisions are rejected at build; README.md:148 namespace inheritance and prefix-on-encode rules. GitHub issue #8: strict decoding is the default and the earlier local-name leniency survives only behind strict: false.',
    limits:
      'A field the schema leaves unannotated carries no namespace constraint in either mode; nested same-name fields under different parents remain supported.',
  },
  histories: { enumerated: NS_CASES, states: ['ns-ok', 'ns-rejected'] },
  label: history => `${history.kind}-${history.schemaIndex}-${NS_CASES.indexOf(history)}`,
  model: history =>
    history.kind === 'build-rejected'
      ? 'rejected'
      : history.kind === 'decode-rejected'
        ? 'decode-threw'
        : history.kind === 'roundtrip'
          ? history.value
          : history.expected,
  reached: history => [history.kind === 'build-rejected' || history.kind === 'decode-rejected' ? 'ns-rejected' : 'ns-ok'],
  driver: (history, observe) => {
    if (history.kind === 'build-rejected') {
      observe('ns-result', runOutcome(() => NS_SCHEMAS[history.schemaIndex]!()).ok ? 'built' : 'rejected');
      return;
    }
    if (history.kind === 'decode-rejected') {
      observe('ns-result', runOutcome(() => nsDecode(history.schemaIndex, history.doc)).ok ? 'decoded' : 'decode-threw');
      return;
    }
    if (history.kind === 'plan') {
      const observed = runOutcome(() => {
        const planned = namespacePlan(DIRECT_PLAN_SCHEMAS[history.schemaIndex]!);
        if ('error' in planned) return 'plan-error';
        return {
          resolvedA: planned.plan.byResolved.get('\u0001Uurn:x\u0000a') ?? null,
          rootAllowsAnyNamespace: planned.plan.rootAllowsAnyNamespace,
        };
      });
      observe('ns-result', observed.ok ? observed.value : 'plan-threw');
      return;
    }
    if (history.kind === 'direct-decode') {
      const observed = runOutcome(() => {
        const planned = namespacePlan(DIRECT_PLAN_SCHEMAS[history.schemaIndex]!);
        if ('error' in planned) throw new Error(planned.error);
        const result = decodeNamesChecked(history.value as Xml.XmlValue, planned.plan, {}, '', true, new WeakMap());
        return Result.isFailure(result) ? 'failed' : result.success;
      });
      observe('ns-result', observed.ok ? observed.value : 'decode-threw');
      return;
    }
    if (history.kind === 'direct-root') {
      const observed = runOutcome(() => {
        const planned = namespacePlan(DIRECT_PLAN_SCHEMAS[history.schemaIndex]!);
        if ('error' in planned) throw new Error(planned.error);
        const actualValue = history.withDecl ? Object.assign([] as unknown as Array<never>, { '@xmlns': 'urn:x' }) : {};
        return Option.match(
          checkRootName(planned.plan, history.expectedName, history.actualName, actualValue as unknown as Xml.XmlValue),
          {
            onNone: () => 'ok',
            onSome: failure => ({ message: failure.message, path: failure.path }),
          }
        );
      });
      observe('ns-result', observed.ok ? observed.value : 'decode-threw');
      return;
    }
    const text = history.kind === 'roundtrip' ? runOutcome(() => nsEncode(history.schemaIndex, history.value)) : { ok: true, value: history.doc };
    if (!text.ok) {
      observe('ns-result', 'encode-threw');
      return;
    }
    const decoded = runOutcome(() => nsDecode(history.schemaIndex, String(text.value), history.kind === 'decode-doc' ? history.strict : undefined));
    observe('ns-result', decoded.ok ? decoded.value : 'decode-threw');
  },
  check: (_history, observations, expected) =>
    differs('ns-result', 'namespace-resolution', observedValueOf(observations, 'ns-result'), expected) ?? pass,
  calibrations: [
    {
      name: 'wrong-ns-value',
      law: 'namespace-resolution',
      history: { enumerated: 0 },
      corrupt: trace => trace.map(observation => (observation.checkpoint === 'ns-result' ? { ...observation, value: { wrong: true } } : observation)),
    },
  ],
  owns: ['src/namespaces.ts#namespacePlan', 'src/namespaces.ts#decodeNamesChecked', 'src/namespaces.ts#checkRootName', 'src/codec.ts#toCodecXml'],
});

type ProductionName = 'name' | 'ncName' | 'qName' | 'nmToken' | 'nmTokens';

const PREDICATES: Record<ProductionName, (value: string, options?: Xml.ValidationOptions) => boolean> = {
  name: (value, options) => Xml.isName(value, options),
  ncName: (value, options) => Xml.isNcName(value, options),
  nmToken: (value, options) => Xml.isNmToken(value, options),
  nmTokens: (value, options) => Xml.isNmTokens(value, options),
  qName: (value, options) => Xml.isQName(value, options),
};

interface SanitizeHistory {
  readonly asciiOnly: boolean;
  readonly production: ProductionName;
  readonly replacement: string;
  readonly text: string;
}

oracleProperty({
  id: 'sanitize-legality',
  law: {
    statement:
      'For every string and production, sanitize returns a string satisfying that production, leaves a valid input unchanged, and sanitizing the result again returns it unchanged.',
    authority:
      'packages/effect-xml-codec/src/naming.ts:505 transforms an invalid string into the nearest valid XML name for the given production. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: sanitized output must always satisfy the production.',
    limits: 'Default replacement character only; custom replacement characters are outside the generated domain.',
  },
  histories: {
    arbitrary: fc.record({
      asciiOnly: fc.boolean(),
      production: fc.constantFrom('name', 'ncName', 'qName', 'nmToken', 'nmTokens'),
      replacement: fc.constantFrom('_', 'x', 'xx'),
      text: fc.string({ maxLength: 20, unit: 'binary' }),
    }),
    states: ['colon-edge', 'valid-input'],
    runs: 100,
    fixedSeeds: [20_261_214],
    constructed: [
      {
        name: 'qname-colon-start',
        enters: ['colon-edge'],
        build: (generated: SanitizeHistory): SanitizeHistory => ({
          ...generated,
          asciiOnly: false,
          production: 'qName',
          replacement: '_',
          text: ':a',
        }),
      },
      {
        name: 'already-valid',
        enters: ['valid-input'],
        build: (generated: SanitizeHistory): SanitizeHistory => ({
          ...generated,
          asciiOnly: false,
          production: 'name',
          replacement: '_',
          text: 'validName',
        }),
      },
    ],
  },
  model: () => ({ curriedSame: true, idempotent: true, legal: true, unchangedIfValid: true }),
  reached: history => {
    const states: Array<string> = [];
    if (history.text.startsWith(':') || history.text.endsWith(':') || history.text.includes('::')) states.push('colon-edge');
    if (PREDICATES[history.production](history.text, { asciiOnly: history.asciiOnly })) states.push('valid-input');
    return states;
  },
  driver: (history, observe) => {
    try {
      const options = { asciiOnly: history.asciiOnly, replacement: history.replacement };
      const sanitized = Xml.sanitize(history.text, history.production, options);
      observe('sanitized', {
        curriedSame: Xml.sanitize(history.production, options)(history.text) === sanitized,
        idempotent: Xml.sanitize(sanitized, history.production, options) === sanitized,
        legal: PREDICATES[history.production](sanitized, { asciiOnly: history.asciiOnly }),
        unchangedIfValid: !PREDICATES[history.production](history.text, { asciiOnly: history.asciiOnly }) || sanitized === history.text,
      });
    } catch {
      observe('sanitized', 'threw');
    }
  },
  check: (_history, observations, expected) =>
    differs('sanitized', 'sanitize-legality', observedValueOf(observations, 'sanitized'), expected) ?? pass,
  calibrations: [
    {
      name: 'still-illegal',
      law: 'sanitize-legality',
      history: { constructed: 'qname-colon-start' },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'sanitized'
            ? { ...observation, value: { curriedSame: true, idempotent: true, legal: false, unchangedIfValid: true } }
            : observation
        ),
    },
  ],
  owns: ['src/naming.ts#sanitize'],
});

type EntityOp =
  | { readonly name: string; readonly type: 'register-add'; readonly value: string }
  | { readonly entries: Readonly<Record<string, string>>; readonly type: 'register-set' }
  | { readonly entries: Readonly<Record<string, string>>; readonly type: 'register-input' }
  | { readonly text: string; readonly type: 'decode' }
  | { readonly type: 'reset' }
  | { readonly type: 'set-version'; readonly version: 1.0 | 1.1 };

interface EntityOptionsData {
  readonly applyArray?: ReadonlyArray<'base' | 'external'>;
  readonly applyTo?: 'all' | 'base' | 'external';
  readonly hook?: 'block' | 'throw';
  readonly leave?: ReadonlyArray<string>;
  readonly limitExpanded?: number;
  readonly limitTotal?: number;
  readonly makeNull?: boolean;
  readonly named?: Readonly<Record<string, string>>;
  readonly namedRaw?: ReadonlyArray<readonly [string, unknown]>;
  readonly postCheck?: 'xy';
  readonly nullNCR?: 'remove' | 'throw';
  readonly numericAllowed?: boolean;
  readonly onNCR?: 'allow' | 'leave' | 'remove' | 'throw';
  readonly remove?: ReadonlyArray<string>;
  readonly xmlVersion?: 1.0 | 1.1;
}

interface EntityScenario {
  readonly name: string;
  readonly options: EntityOptionsData;
  readonly ops: ReadonlyArray<EntityOp>;
}

const ENTITY_SCENARIOS: ReadonlyArray<EntityScenario> = [
  { name: 'builtin', options: {}, ops: [{ text: '&lt;&gt;&amp;&quot;&apos;', type: 'decode' }] },
  { name: 'numeric-forms', options: {}, ops: [{ text: '&#65;&#x42;&#X43;', type: 'decode' }] },
  { name: 'unknown-literal', options: {}, ops: [{ text: 'a &nosuch; & b &amp', type: 'decode' }] },
  { name: 'custom-named', options: { named: { eacute: 'é', foo: '&lt;' } }, ops: [{ text: 'caf&eacute; &foo;', type: 'decode' }] },
  { name: 'leave-remove', options: { leave: ['lt'], remove: ['gt'] }, ops: [{ text: '&lt;&gt;&amp;', type: 'decode' }] },
  { name: 'ncr-default-c0', options: {}, ops: [{ text: 'a&#1;b&#x1F;c&#0;d', type: 'decode' }] },
  { name: 'ncr-11-allow', options: { xmlVersion: 1.1 }, ops: [{ text: 'a&#1;b', type: 'decode' }] },
  { name: 'ncr-throw', options: { onNCR: 'throw' }, ops: [{ text: 'a&#1;b', type: 'decode' }] },
  { name: 'ncr-leave', options: { onNCR: 'leave' }, ops: [{ text: 'a&#65;b', type: 'decode' }] },
  { name: 'numeric-disallowed', options: { numericAllowed: false }, ops: [{ text: 'a&#65;b&#0;c', type: 'decode' }] },
  {
    name: 'external-lifecycle',
    options: {},
    ops: [
      { name: 'ext', type: 'register-add', value: '<b>' },
      { text: '&ext;', type: 'decode' },
      { type: 'reset' },
      { text: '&ext;', type: 'decode' },
    ],
  },
  {
    name: 'external-amp-dropped',
    options: {},
    ops: [
      { name: 'bad', type: 'register-add', value: 'a & b' },
      { text: '&bad;', type: 'decode' },
    ],
  },
  {
    name: 'input-reset',
    options: {},
    ops: [
      { entries: { inp: 'IN' }, type: 'register-input' },
      { text: '&inp;', type: 'decode' },
      { type: 'reset' },
      { text: '&inp;', type: 'decode' },
    ],
  },
  {
    name: 'hook-block',
    options: { hook: 'block' },
    ops: [
      { name: 'x', type: 'register-add', value: 'y' },
      { text: '&x;', type: 'decode' },
    ],
  },
  {
    name: 'hook-throw-set-preserves',
    options: {},
    ops: [
      { entries: { brand: 'Acme' }, type: 'register-set' },
      { name: 'x', type: 'register-add', value: 'y' },
      { text: '&brand;', type: 'decode' },
    ],
  },
  {
    name: 'limits-all',
    options: { applyTo: 'all', limitTotal: 2 },
    ops: [{ text: '&lt;&lt;', type: 'decode' }, { text: '&lt;', type: 'decode' }, { type: 'reset' }, { text: '&lt;', type: 'decode' }],
  },
  { name: 'limits-expanded', options: { applyTo: 'all', limitExpanded: 5, named: { x: 'abcdefghij' } }, ops: [{ text: '&x;', type: 'decode' }] },
  {
    name: 'limits-external-default',
    options: { limitTotal: 1 },
    ops: [
      { name: 'e', type: 'register-add', value: 'v' },
      { text: '&e;&e;', type: 'decode' },
    ],
  },
  {
    name: 'postcheck',
    options: { postCheck: 'xy' },
    ops: [
      { text: 'X&amp;X', type: 'decode' },
      { text: 'XX', type: 'decode' },
    ],
  },
  {
    name: 'set-version',
    options: {},
    ops: [
      { text: 'a&#1;b', type: 'decode' },
      { type: 'set-version', version: 1.1 },
      { text: 'a&#1;b', type: 'decode' },
    ],
  },
  {
    name: 'invalid-register-names',
    options: {},
    ops: [
      { name: 'a&b', type: 'register-add', value: 'v' },
      { name: '#x', type: 'register-add', value: 'v' },
      { name: 'a b', type: 'register-add', value: 'v' },
      { text: '&a&b;&a b;', type: 'decode' },
    ],
  },
  {
    name: 'set-invalid-preserves',
    options: {},
    ops: [
      { entries: { brand: 'Acme' }, type: 'register-set' },
      { entries: { '#bad': 'x' }, type: 'register-set' },
      { text: '&brand;', type: 'decode' },
    ],
  },
  {
    name: 'envelopes',
    options: {
      namedRaw: [
        ['e', { __regex: '&e;', val: 'é' }],
        ['f', { val: 'F' }],
        ['n', 42],
      ],
    },
    ops: [{ text: '&e;&f;&n;', type: 'decode' }],
  },
  { name: 'limits-apply-array', options: { applyArray: ['base'], limitTotal: 1 }, ops: [{ text: '&lt;&lt;', type: 'decode' }] },
  { name: 'limits-apply-empty', options: { applyArray: [], limitTotal: 1 }, ops: [{ text: '&lt;&lt;&lt;', type: 'decode' }] },
  {
    name: 'input-hook-block',
    options: { hook: 'block' },
    ops: [
      { entries: { inp: 'IN' }, type: 'register-input' },
      { text: '&inp;', type: 'decode' },
    ],
  },
  { name: 'make-null', options: { makeNull: true }, ops: [] },
];

interface DecoderModelState {
  base: Map<string, string>;
  counts: { base: number; external: number };
  expanded: { base: number; external: number };
  external: Map<string, string>;
  input: Map<string, string>;
  version: 1.0 | 1.1;
}

const NCR_LEVEL = { allow: 0, leave: 1, remove: 2, throw: 3 } as const;

const modelEntitySequence = (scenario: EntityScenario): ReadonlyArray<unknown> => {
  const options = scenario.options;
  if (options.makeNull === true) return ['make-error'];
  const base = new Map<string, string>([
    ['lt', '<'],
    ['gt', '>'],
    ['amp', '&'],
    ['apos', "'"],
    ['quot', '"'],
  ]);
  for (const [key, value] of Object.entries(options.named ?? {})) base.set(key, value);
  for (const [key, raw] of options.namedRaw ?? []) {
    if (typeof raw === 'string') base.set(key, raw);
    else if (typeof raw === 'object' && raw !== null && typeof (raw as { val?: unknown }).val === 'string') {
      base.set(key, (raw as { val: string }).val);
    }
  }
  const state: DecoderModelState = {
    base,
    counts: { base: 0, external: 0 },
    expanded: { base: 0, external: 0 },
    external: new Map(),
    input: new Map(),
    version: options.xmlVersion ?? 1.0,
  };
  const outputs: Array<unknown> = [];
  const applySet = (): ReadonlyArray<'base' | 'external'> =>
    options.applyArray ?? (options.applyTo === 'all' ? ['base', 'external'] : options.applyTo === 'base' ? ['base'] : ['external']);
  const charge = (tier: 'base' | 'external', expansionLength: number, tokenLength: number): boolean => {
    state.counts[tier] += 1;
    state.expanded[tier] += Math.max(0, expansionLength - tokenLength);
    if (!applySet().includes(tier)) return true;
    if (options.limitTotal !== undefined && options.limitTotal > 0 && state.counts[tier] > options.limitTotal) return false;
    if (options.limitExpanded !== undefined && options.limitExpanded > 0 && state.expanded[tier] > options.limitExpanded) return false;
    return true;
  };
  const invalidExternalName = (name: string): boolean => name.includes('&') || name.includes('#') || name.includes('<');
  const register = (op: EntityOp): 'ok' | 'error' => {
    if (op.type === 'register-add' && invalidExternalName(op.name)) return 'error';
    if (op.type === 'register-set' && Object.keys(op.entries).some(invalidExternalName)) return 'error';
    if (options.hook === 'throw') return 'error';
    if (op.type === 'register-add') {
      if (op.value.includes('&')) return 'ok';
      if (options.hook !== 'block') state.external.set(op.name, op.value);
      return 'ok';
    }
    if (op.type === 'register-set') {
      if (options.hook !== 'block') {
        state.external = new Map(Object.entries(op.entries));
      }
      return 'ok';
    }
    if (op.type === 'register-input' && options.hook !== 'block') {
      for (const [key, value] of Object.entries(op.entries)) state.input.set(key, value);
    }
    return 'ok';
  };
  const decodeOne = (text: string): { ok: boolean; value?: string } => {
    if (!text.includes('&')) return { ok: true, value: text };
    let out = '';
    let last = 0;
    let failed = false;
    const pattern = /&(#(?:[xX][0-9A-Fa-f]+|\d+)|[^;&]+)?;/g;
    let match: RegExpExecArray | null;
    while (!failed && (match = pattern.exec(text)) !== null) {
      const token = match[0];
      const name = match[1] ?? '';
      out += text.slice(last, match.index);
      last = match.index + token.length;
      if (name === '') {
        out += token;
        continue;
      }
      if ((options.leave ?? []).includes(name)) {
        out += token;
        continue;
      }
      if ((options.remove ?? []).includes(name)) {
        if (!charge('external', 0, token.length)) failed = true;
        continue;
      }
      if (name.startsWith('#')) {
        const rest = name.slice(1);
        const codePoint = rest.startsWith('x') || rest.startsWith('X') ? Number.parseInt(rest.slice(1), 16) : Number.parseInt(rest, 10);
        if (!Number.isFinite(codePoint) || codePoint > 0x10_ff_ff) {
          out += token;
          continue;
        }
        let floor = 0;
        if (codePoint === 0) floor = Math.max(NCR_LEVEL.remove, options.nullNCR === 'throw' ? NCR_LEVEL.throw : NCR_LEVEL.remove);
        else if (codePoint >= 0xd8_00 && codePoint <= 0xdf_ff) floor = NCR_LEVEL.remove;
        else if (codePoint < 0x20 && codePoint !== 9 && codePoint !== 10 && codePoint !== 13 && state.version === 1.0) floor = NCR_LEVEL.remove;
        let level: number;
        if (options.numericAllowed === false) {
          if (floor < NCR_LEVEL.remove) {
            out += token;
            continue;
          }
          level = floor;
        } else {
          level = Math.max(NCR_LEVEL[options.onNCR ?? 'allow'], floor);
        }
        if (level === NCR_LEVEL.throw) {
          failed = true;
          break;
        }
        if (level === NCR_LEVEL.leave) {
          out += token;
          continue;
        }
        const replacement = level === NCR_LEVEL.remove ? '' : String.fromCodePoint(codePoint);
        if (!charge('base', replacement.length, token.length)) failed = true;
        out += replacement;
        continue;
      }
      const fromInput = state.input.get(name);
      const fromExternal = state.external.get(name);
      const replacement = fromInput ?? fromExternal ?? state.base.get(name);
      if (replacement === undefined) {
        out += token;
        continue;
      }
      const tier = fromInput !== undefined || fromExternal !== undefined ? 'external' : 'base';
      if (!charge(tier, replacement.length, token.length)) failed = true;
      out += replacement;
    }
    if (failed) return { ok: false };
    out += text.slice(last);
    if (options.postCheck === 'xy' && text.includes('&')) out = out.replaceAll('X', 'Y');
    return { ok: true, value: out };
  };
  for (const op of scenario.ops) {
    if (op.type === 'decode') {
      outputs.push(decodeOne(op.text));
    } else if (op.type === 'set-version') {
      state.version = op.version;
      outputs.push('ok');
    } else if (op.type === 'reset') {
      state.input = new Map();
      state.counts = { base: 0, external: 0 };
      state.expanded = { base: 0, external: 0 };
      outputs.push('ok');
    } else {
      outputs.push(register(op));
    }
  }
  return outputs;
};

const decoderOptionsFor = (data: EntityOptionsData): Xml.EntityDecoderOptions => {
  const options: Xml.EntityDecoderOptions = {};
  if (data.named !== undefined) options.namedEntities = { ...data.named };
  if (data.namedRaw !== undefined) {
    options.namedEntities = {
      ...options.namedEntities,
      ...Object.fromEntries(
        data.namedRaw.map(([key, raw]) => [
          key,
          typeof raw === 'object' && raw !== null && '__regex' in raw
            ? { regex: new RegExp(String((raw as { __regex: unknown }).__regex)), val: (raw as unknown as { val: unknown }).val }
            : raw,
        ])
      ),
    } as NonNullable<Xml.EntityDecoderOptions['namedEntities']>;
  }
  if (data.postCheck === 'xy') options.postCheck = resolved => resolved.replaceAll('X', 'Y');
  if (data.leave !== undefined) options.leave = [...data.leave];
  if (data.remove !== undefined) options.remove = [...data.remove];
  if (data.numericAllowed !== undefined) options.numericAllowed = data.numericAllowed;
  if (data.hook !== undefined) {
    const hook = (): Xml.EntityHookAction => (data.hook === 'block' ? Xml.ENTITY_ACTION.BLOCK : Xml.ENTITY_ACTION.THROW);
    options.onExternalEntity = hook;
    options.onInputEntity = hook;
  }
  if (data.limitTotal !== undefined || data.limitExpanded !== undefined || data.applyTo !== undefined) {
    options.limit = {
      ...(data.limitExpanded === undefined ? {} : { maxExpandedLength: data.limitExpanded }),
      ...(data.limitTotal === undefined ? {} : { maxTotalExpansions: data.limitTotal }),
      ...(data.applyArray !== undefined
        ? { applyLimitsTo: [...data.applyArray] }
        : data.applyTo === undefined
          ? {}
          : { applyLimitsTo: data.applyTo }),
    };
  }
  if (data.xmlVersion !== undefined || data.onNCR !== undefined || data.nullNCR !== undefined) {
    options.ncr = {
      ...(data.xmlVersion === undefined ? {} : { xmlVersion: data.xmlVersion }),
      ...(data.onNCR === undefined ? {} : { onNCR: data.onNCR }),
      ...(data.nullNCR === undefined ? {} : { nullNCR: data.nullNCR }),
    };
  }
  return options;
};

oracleProperty({
  id: 'entity-decoder-model',
  law: {
    statement:
      'For every entity-decoder scenario, registration, decoding, and reset results equal the independent model, including tiered limits, leave and remove lists, hooks, and numeric-reference policy.',
    authority:
      'packages/effect-xml-codec/src/entities/entity-decoder.ts:184 the limit tiers and ceilings; entity-decoder.ts:219 the numeric-reference policy floors; entity-decoder.ts:577 resolution order input, external, then base.',
    limits:
      'Post-check hooks and envelope entity values are outside the scenario grammar; registration hooks are modeled only as block or throw for both tiers.',
  },
  histories: { enumerated: ENTITY_SCENARIOS, states: ['entity-ok', 'entity-error'] },
  label: history => history.name,
  model: history => modelEntitySequence(history),
  reached: history => {
    const outputs = modelEntitySequence(history);
    const hasError = outputs.some(
      output => output === 'error' || (typeof output === 'object' && output !== null && (output as { ok?: unknown }).ok === false)
    );
    return [hasError ? 'entity-error' : 'entity-ok'];
  },
  driver: (history, observe) => {
    if (history.options.makeNull === true) {
      observe('entity-outputs', runOutcome(() => Effect.runSync(Xml.EntityDecoder.make(null as never))).ok ? ['made'] : ['make-error']);
      return;
    }
    const made = runOutcome(() => Effect.runSync(Xml.EntityDecoder.make(decoderOptionsFor(history.options))));
    if (!made.ok) {
      observe('entity-outputs', 'make-threw');
      return;
    }
    const decoder = made.value as Xml.EntityDecoder;
    const outputs: Array<unknown> = [];
    for (const op of history.ops) {
      if (op.type === 'decode') {
        const result = runOutcome(() => Effect.runSync(decoder.decode(op.text)));
        outputs.push(result.ok ? { ok: true, value: result.value } : { ok: false });
      } else if (op.type === 'set-version') {
        outputs.push(runOutcome(() => Effect.runSync(Effect.sync(() => decoder.setXmlVersion(op.version)))).ok ? 'ok' : 'error');
      } else if (op.type === 'reset') {
        outputs.push(runOutcome(() => Effect.runSync(Effect.sync(() => decoder.reset()))).ok ? 'ok' : 'error');
      } else if (op.type === 'register-add') {
        outputs.push(runOutcome(() => Effect.runSync(decoder.addExternalEntity(op.name, op.value))).ok ? 'ok' : 'error');
      } else if (op.type === 'register-set') {
        outputs.push(runOutcome(() => Effect.runSync(decoder.setExternalEntities({ ...op.entries }))).ok ? 'ok' : 'error');
      } else {
        outputs.push(runOutcome(() => Effect.runSync(decoder.addInputEntities({ ...op.entries }))).ok ? 'ok' : 'error');
      }
    }
    observe('entity-outputs', outputs);
  },
  check: (_history, observations, expected) =>
    differs('entity-outputs', 'entity-decoder-model', observedValueOf(observations, 'entity-outputs'), expected) ?? pass,
  calibrations: [
    {
      name: 'wrong-entity-output',
      law: 'entity-decoder-model',
      history: { enumerated: 0 },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'entity-outputs' ? { ...observation, value: [{ ok: true, value: 'bogus' }] } : observation
        ),
    },
  ],
  owns: ['src/entities/entity-decoder.ts'],
});

interface RenderOptionsCase {
  readonly expected: { readonly ok: boolean; readonly text?: string };
  readonly options: Xml.XmlRenderOptions;
  readonly tag: string;
  readonly value: Xml.XmlValue;
}

const RENDER_OPTION_CASES: ReadonlyArray<RenderOptionsCase> = [
  {
    expected: { ok: true, text: '<root>\n  <a>\n    <b>x</b>\n  </a>\n  <c>y</c>\n</root>\n' },
    options: { format: true },
    tag: 'format-nested',
    value: { a: { b: 'x' }, c: 'y' },
  },
  {
    expected: { ok: true, text: '<root>\n  t\n  <b>x</b>\n</root>\n' },
    options: { format: true },
    tag: 'format-text',
    value: { '#text': 't', b: 'x' },
  },
  {
    expected: { ok: true, text: '<root>\n\t<a>\n\t\t<b>x</b>\n\t</a>\n</root>\n' },
    options: { format: true, indent: '\t' },
    tag: 'format-indent',
    value: { a: { b: 'x' } },
  },
  {
    expected: { ok: true, text: '<root a="8" z="9"><a>2</a><z>1</z></root>' },
    options: { sortKeys: true },
    tag: 'sort-keys',
    value: { '@a': '8', '@z': '9', a: '2', z: '1' },
  },
  {
    expected: { ok: true, text: '<root z="9" a="8"><z>1</z><a>2</a></root>' },
    options: {},
    tag: 'insertion-order',
    value: { '@z': '9', '@a': '8', z: '1', a: '2' },
  },
  { expected: { ok: true, text: '<root><a></a></root>' }, options: { suppressEmptyNode: false }, tag: 'suppress-false', value: { a: '' } },
  { expected: { ok: true, text: '<root><a/></root>' }, options: {}, tag: 'suppress-default', value: { a: '' } },
  { expected: { ok: false }, options: { name: 'error' }, tag: 'name-error', value: { 'a b': 'x' } },
  { expected: { ok: true, text: '<root><a_b>x</a_b></root>' }, options: {}, tag: 'name-repair', value: { 'a b': 'x' } },
  { expected: { ok: true, text: '<root><a b>x</a b></root>' }, options: { name: 'ignore' }, tag: 'name-ignore', value: { 'a b': 'x' } },
  { expected: { ok: false }, options: { maxDepth: 1 }, tag: 'max-depth-exceeded', value: { a: { b: 'x' } } },
  { expected: { ok: true, text: '<root><a><b>x</b></a></root>' }, options: { maxDepth: 2 }, tag: 'max-depth-ok', value: { a: { b: 'x' } } },
  { expected: { ok: true, text: '<r><i>x</i><i>y</i></r>' }, options: { itemName: 'i', rootName: 'r' }, tag: 'root-array-names', value: ['x', 'y'] },
  { expected: { ok: false }, options: {}, tag: 'forbidden-text', value: { a: '\u0000' } },
  { expected: { ok: false }, options: {}, tag: 'forbidden-attr', value: { '@x': '\u0001', a: 't' } },
  { expected: { ok: false }, options: {}, tag: 'forbidden-surrogate', value: { a: '\uD800x' } },
  { expected: { ok: false }, options: {}, tag: 'forbidden-fffe', value: { a: '\uFFFE' } },
  { expected: { ok: true, text: '<root><a>cr&#13;here</a></root>' }, options: {}, tag: 'cr-text-escape', value: { a: 'cr\rhere' } },
  { expected: { ok: true, text: '<root><_x>v</_x></root>' }, options: { xmlVersion: '1.1' }, tag: 'version-name-repair', value: { '\u0487x': 'v' } },
  {
    expected: { ok: true, text: '<root><a>x&#1;y</a></root>' },
    options: { xmlVersion: '1.1' },
    tag: 'version-11-control-reference',
    value: { a: 'x\u0001y' },
  },
  { expected: { ok: false }, options: { xmlVersion: '1.1' }, tag: 'version-11-fffe-forbidden', value: { a: '\uFFFE' } },
  {
    expected: { ok: true, text: '<root x="&#1;"><a>t</a></root>' },
    options: { xmlVersion: '1.1' },
    tag: 'version-11-attr-control-reference',
    value: { '@x': '\u0001', a: 't' },
  },
  {
    expected: { ok: true, text: '<root><a>x&#128;y</a></root>' },
    options: { xmlVersion: '1.1' },
    tag: 'version-11-c1-reference',
    value: { a: 'x\u0080y' },
  },
  {
    expected: { ok: true, text: '<root><a>x\u00A0y</a></root>' },
    options: { xmlVersion: '1.1' },
    tag: 'version-11-nbsp-literal',
    value: { a: 'x\u00A0y' },
  },
  {
    expected: { ok: true, text: '<root><a>x&#133;y</a></root>' },
    options: { xmlVersion: '1.1' },
    tag: 'version-11-nel-reference',
    value: { a: 'x\u0085y' },
  },
  {
    expected: { ok: true, text: '<root><a>x&#8232;y</a></root>' },
    options: { xmlVersion: '1.1' },
    tag: 'version-11-ls-reference',
    value: { a: 'x\u2028y' },
  },
];

oracleProperty({
  id: 'render-options',
  law: {
    statement:
      'For every render-options case, renderXml produces the modeled text or a typed render failure, including formatting, key sorting, empty-node suppression, name modes, depth limits, and forbidden-character rejection.',
    authority:
      'packages/effect-xml-codec/src/render.ts:90 the render options; render.ts:52 carriage returns are references because parsers normalize literal CR. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: forbidden XML characters fail rendering.',
    limits: 'Exact-text cases cover the option combinations listed; tracing and benchmark surfaces are outside.',
  },
  histories: { enumerated: RENDER_OPTION_CASES, states: ['render-ok', 'render-error'] },
  label: history => history.tag,
  model: history => history.expected,
  reached: history => [history.expected.ok ? 'render-ok' : 'render-error'],
  driver: (history, observe) => {
    const rendered = runOutcome(() => Effect.runSync(Xml.renderXml(history.value, history.options)));
    observe('rendered', rendered.ok ? { ok: true, text: rendered.value } : { ok: false });
  },
  check: (_history, observations, expected) => differs('rendered', 'render-options', observedValueOf(observations, 'rendered'), expected) ?? pass,
  calibrations: [
    {
      name: 'wrong-text',
      law: 'render-options',
      history: { enumerated: 0 },
      corrupt: trace =>
        trace.map(observation => (observation.checkpoint === 'rendered' ? { ...observation, value: { ok: true, text: 'bogus' } } : observation)),
    },
  ],
  owns: ['src/render.ts#renderXml'],
});

interface ParseOptionsCase {
  readonly doc: string;
  readonly expected: { readonly ok: boolean; readonly value?: Xml.XmlValue };
  readonly options: Xml.XmlParseOptions;
  readonly tag: string;
}

const PARSE_OPTION_CASES: ReadonlyArray<ParseOptionsCase> = [
  { doc: '<a>  x  </a>', expected: { ok: true, value: 'x' }, options: {}, tag: 'trim-default' },
  { doc: '<a>  x  </a>', expected: { ok: true, value: '  x  ' }, options: { preserveWhitespace: true }, tag: 'preserve' },
  { doc: '<a><1b>x</1b></a>', expected: { ok: false }, options: { name: 'error' }, tag: 'name-error' },
  { doc: '<a><1b>x</1b></a>', expected: { ok: true, value: { _1b: 'x' } }, options: {}, tag: 'name-repair-element' },
  { doc: '<a 1x="v"/>', expected: { ok: true, value: { '@_1x': 'v' } }, options: {}, tag: 'name-repair-attr' },
  { doc: '<a><1b>x</1b></a>', expected: { ok: true, value: { '1b': 'x' } }, options: { name: 'ignore' }, tag: 'name-ignore' },
  { doc: '<a><b><c>x</c></b></a>', expected: { ok: false }, options: { maxDepth: 1 }, tag: 'max-depth-exceeded' },
  { doc: '<a><b><c>x</c></b></a>', expected: { ok: true, value: { b: { c: 'x' } } }, options: { maxDepth: 2 }, tag: 'max-depth-ok' },
  { doc: '<a><\u0487x>v</\u0487x></a>', expected: { ok: false }, options: { name: 'error', xmlVersion: '1.1' }, tag: 'version-name-error' },
  { doc: '<!DOCTYPE a><a>x</a>', expected: { ok: false }, options: { rejectDoctype: true }, tag: 'reject-doctype' },
  { doc: '<a>x</a>', expected: { ok: true, value: 'x' }, options: { rejectDoctype: true }, tag: 'reject-doctype-absent' },
  { doc: '<a>&#1;</a>', expected: { ok: true, value: '\u0001' }, options: { xmlVersion: '1.1' }, tag: 'version-11-control-reference' },
  { doc: '<a>x\u0085y</a>', expected: { ok: true, value: 'x\ny' }, options: { xmlVersion: '1.1' }, tag: 'version-11-literal-nel' },
  { doc: '<a>x\u2028y</a>', expected: { ok: true, value: 'x\ny' }, options: { xmlVersion: '1.1' }, tag: 'version-11-literal-ls' },
  { doc: '<a>&#133;</a>', expected: { ok: true, value: '\u0085' }, options: { xmlVersion: '1.1' }, tag: 'version-11-nel-reference' },
  { doc: '<a>x&#8232;y</a>', expected: { ok: true, value: 'x\u2028y' }, options: { xmlVersion: '1.1' }, tag: 'version-11-ls-reference' },
];

oracleProperty({
  id: 'parse-options',
  law: {
    statement:
      'For every parse-options case, parseXml returns the modeled value or a typed parse failure under the given whitespace, name-mode, version, and depth options.',
    authority:
      'packages/effect-xml-codec/src/parse.ts:41 the parse options. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: spec normalization and strict forbidden-character parsing.',
    limits: 'Cases cover the option combinations listed; DTD internal entities are not read, so a reference to one fails as unknown.',
  },
  histories: { enumerated: PARSE_OPTION_CASES, states: ['parse-ok', 'parse-error'] },
  label: history => history.tag,
  model: history => history.expected,
  reached: history => [history.expected.ok ? 'parse-ok' : 'parse-error'],
  driver: (history, observe) => {
    const parsed = runOutcome(() => Effect.runSync(Xml.parseXml(history.doc, history.options)));
    observe('parsed', parsed.ok ? { ok: true, value: parsed.value } : { ok: false });
  },
  check: (_history, observations, expected) => differs('parsed', 'parse-options', observedValueOf(observations, 'parsed'), expected) ?? pass,
  calibrations: [
    {
      name: 'wrong-parse-value',
      law: 'parse-options',
      history: { enumerated: 1 },
      corrupt: trace =>
        trace.map(observation => (observation.checkpoint === 'parsed' ? { ...observation, value: { ok: true, value: 'bogus' } } : observation)),
    },
  ],
  owns: ['src/parse.ts#parseXml'],
});

const CodecOptionsSchema = Schema.Struct({ t: Schema.String });
const IllegalFieldSchema = Schema.Struct({ 'a b': Schema.String });
const IdentifierSchema = Schema.Struct({ t: Schema.String }).annotate({ identifier: 'thing' });
const TitleSchema = Schema.Struct({ t: Schema.String }).annotate({ title: 'thing2' });

type CodecOptionsCase =
  | { readonly kind: 'decode'; readonly tag: string; readonly text: string; readonly value: unknown; readonly which: number }
  | { readonly kind: 'encode'; readonly tag: string; readonly text?: string; readonly value: unknown; readonly which: number };

const CODEC_OPTION_CASES: ReadonlyArray<CodecOptionsCase> = [
  { kind: 'decode', tag: 'preserve-true', text: '<r><t>  padded  </t></r>', value: { t: '  padded  ' }, which: 0 },
  { kind: 'decode', tag: 'preserve-default', text: '<r><t>  padded  </t></r>', value: { t: 'padded' }, which: 1 },
  { kind: 'encode', tag: 'name-error', value: { 'a b': 'x' }, which: 2 },
  { kind: 'encode', tag: 'identifier-root', text: '<thing><t>x</t></thing>', value: { t: 'x' }, which: 3 },
  { kind: 'encode', tag: 'title-root', text: '<thing2><t>x</t></thing2>', value: { t: 'x' }, which: 4 },
];

const codecForCase = (which: number): Schema.Schema<never> => {
  switch (which) {
    case 0:
      return Xml.toCodecXml(CodecOptionsSchema, { preserveWhitespace: true, rootName: 'r' }) as unknown as Schema.Schema<never>;
    case 1:
      return Xml.toCodecXml(CodecOptionsSchema, { rootName: 'r' }) as unknown as Schema.Schema<never>;
    case 2:
      return Xml.toCodecXml(IllegalFieldSchema, { name: 'error', rootName: 'r' }) as unknown as Schema.Schema<never>;
    case 3:
      return Xml.toCodecXml(IdentifierSchema) as unknown as Schema.Schema<never>;
    default:
      return Xml.toCodecXml(TitleSchema) as unknown as Schema.Schema<never>;
  }
};

oracleProperty({
  id: 'codec-options',
  law: {
    statement:
      'For every codec-options case, encoding or decoding through toCodecXml succeeds with the modeled text or value, honoring preserveWhitespace, name mode, and identifier or title root naming.',
    authority:
      'packages/effect-xml-codec/src/codec.ts:73 root naming falls back to identifier and title annotations; codec.ts:109 options are render and parse options together.',
    limits: 'Cases cover the option combinations listed.',
  },
  histories: { enumerated: CODEC_OPTION_CASES, states: ['codec-ok', 'codec-error'] },
  label: history => history.tag,
  model: history => (history.kind === 'encode' ? (history.text === undefined ? 'encode-threw' : history.text) : history.value),
  reached: history => [history.kind === 'encode' && history.text === undefined ? 'codec-error' : 'codec-ok'],
  driver: (history, observe) => {
    const codec = codecForCase(history.which);
    if (history.kind === 'encode') {
      const encoded = runOutcome(() => encodeUnknown(codec)(history.value));
      observe('codec-result', encoded.ok ? encoded.value : 'encode-threw');
    } else {
      const decoded = runOutcome(() => decodeUnknown(codec)(history.text));
      observe('codec-result', decoded.ok ? decoded.value : 'decode-threw');
    }
  },
  check: (_history, observations, expected) =>
    differs('codec-result', 'codec-options', observedValueOf(observations, 'codec-result'), expected) ?? pass,
  calibrations: [
    {
      name: 'wrong-codec-value',
      law: 'codec-options',
      history: { enumerated: 0 },
      corrupt: trace =>
        trace.map(observation => (observation.checkpoint === 'codec-result' ? { ...observation, value: { t: 'bogus' } } : observation)),
    },
  ],
  owns: ['src/codec.ts#toCodecXml'],
});
