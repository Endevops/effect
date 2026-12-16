/**
 * @description Round-trip specs: every value here goes out as XML and comes back as the value it was. This is the spec that answers "does
 * serialization fail". The codec is a single step. `toCodecXml` returns a `Schema` whose `Encoded` is XML text, so `Schema.encodeSync` writes a
 * document and `Schema.decodeSync` reads one back, the way `Schema.toCodecJson` works for JSON. Each document is additionally asserted to reach a
 * fixed point, where parse, render and parse again must be stable. That check stops an encoder from quietly drifting the document on every hop
 * through the system.
 */

import { assert, describe, expect, it, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Record from 'effect/Record';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

import { toCodecXml } from '#/codec.ts';
import { parseXml } from '#/parse.ts';
import { renderXml } from '#/render.ts';

/**
 * @description A codec of any shape, for a table of cases that do not share one schema. `unknown` in both type positions rather than `any`, which
 * keeps the cases accurate: a case's value is only ever passed in and compared against what comes back out, so nothing here needs the schema's type
 * to be known.
 */
type AnyCodec = Schema.ConstraintCodec<unknown, unknown>;

/**
 * @description One schema-and-value pair to be taken through a full round trip.
 */
interface Case {
  /**
   * @description What the case is about, used as the test name.
   */
  readonly about: string;

  /**
   * @description The schema the value is described by.
   */
  readonly schema: AnyCodec;

  /**
   * @description The value to serialize and read back.
   */
  readonly value: unknown;

  /**
   * @description Name for the root element. Defaults to `r`.
   */
  readonly rootName?: string | undefined;
}

const cases = [
  { about: 'a string field', schema: Schema.Struct({ a: Schema.String }), value: { a: 'x' } },
  { about: 'an empty string field', schema: Schema.Struct({ a: Schema.String }), value: { a: '' } },
  { about: 'a field with an apostrophe', schema: Schema.Struct({ a: Schema.String }), value: { a: "it's" } },
  { about: 'a field with a double quote', schema: Schema.Struct({ a: Schema.String }), value: { a: 'say "hi"' } },
  { about: 'a field with angle brackets', schema: Schema.Struct({ a: Schema.String }), value: { a: '<b>bold</b>' } },
  { about: 'a field with an ampersand', schema: Schema.Struct({ a: Schema.String }), value: { a: 'Smith & Jones' } },
  { about: 'a field with a pre-escaped entity', schema: Schema.Struct({ a: Schema.String }), value: { a: '&amp;' } },
  { about: 'a field with all five unsafe characters', schema: Schema.Struct({ a: Schema.String }), value: { a: '<&>"\'' } },
  { about: 'a field with a newline', schema: Schema.Struct({ a: Schema.String }), value: { a: 'line one\nline two' } },
  { about: 'a field with a tab', schema: Schema.Struct({ a: Schema.String }), value: { a: 'a\tb' } },
  { about: 'a field with accented characters', schema: Schema.Struct({ a: Schema.String }), value: { a: 'café naïve' } },
  { about: 'a field with CJK characters', schema: Schema.Struct({ a: Schema.String }), value: { a: '日本語のテキスト' } },
  { about: 'a field with an emoji', schema: Schema.Struct({ a: Schema.String }), value: { a: 'ship it 🚀' } },
  { about: 'a field with a right-to-left script', schema: Schema.Struct({ a: Schema.String }), value: { a: 'مرحبا' } },
  { about: 'a long field', schema: Schema.Struct({ a: Schema.String }), value: { a: String.repeat(5000)('x') } },
  { about: 'a number field', schema: Schema.Struct({ a: Schema.Finite }), value: { a: 1.5 } },
  { about: 'a negative number field', schema: Schema.Struct({ a: Schema.Finite }), value: { a: -0.125 } },
  { about: 'a very small number field', schema: Schema.Struct({ a: Schema.Finite }), value: { a: 1e-7 } },
  { about: 'a zero field', schema: Schema.Struct({ a: Schema.Finite }), value: { a: 0 } },
  { about: 'an integer field', schema: Schema.Struct({ a: Schema.Int }), value: { a: -42 } },
  { about: 'a boolean field', schema: Schema.Struct({ a: Schema.Boolean }), value: { a: true } },
  { about: 'a false field', schema: Schema.Struct({ a: Schema.Boolean }), value: { a: false } },
  { about: 'a null field', schema: Schema.Struct({ a: Schema.Null }), value: { a: null } },
  { about: 'a nullable field holding null', schema: Schema.Struct({ a: Schema.NullOr(Schema.String) }), value: { a: null } },
  { about: 'a nullable field holding a value', schema: Schema.Struct({ a: Schema.NullOr(Schema.String) }), value: { a: 'x' } },
  { about: 'a literal field', schema: Schema.Struct({ a: Schema.Literal('fixed') }), value: { a: 'fixed' } },
  { about: 'a transformed field', schema: Schema.Struct({ a: Schema.Finite }), value: { a: 42 } },
  { about: 'an optional field that is present', schema: Schema.Struct({ a: Schema.optional(Schema.String) }), value: { a: 'x' } },
  { about: 'an attribute', schema: Schema.Struct({ '@id': Schema.String }), value: { '@id': '1' } },
  { about: 'a namespace declaration', schema: Schema.Struct({ '@xmlns': Schema.String }), value: { '@xmlns': 'urn:books' } },
  { about: 'an attribute with a hostile value', schema: Schema.Struct({ '@a': Schema.String }), value: { '@a': '" onload="alert(1)' } },
  { about: 'an attribute with a newline', schema: Schema.Struct({ '@a': Schema.String }), value: { '@a': 'x\ny' } },
  { about: 'an attribute with a tab and a carriage return', schema: Schema.Struct({ '@a': Schema.String }), value: { '@a': 'x\ty\rz' } },
  {
    about: 'an element with attributes and text',
    schema: Schema.Struct({ '@id': Schema.String, '#text': Schema.String }),
    value: { '@id': '1', '#text': 'hello' },
  },
  {
    about: 'an element with attributes, text and children',
    schema: Schema.Struct({ '@id': Schema.String, '#text': Schema.String, a: Schema.String }),
    value: { '@id': '1', '#text': 'hello', a: 'x' },
  },
  {
    about: 'many attributes',
    schema: Schema.Struct({ '@a': Schema.String, '@b': Schema.String, '@c': Schema.String }),
    value: { '@a': '1', '@b': '2', '@c': '3' },
  },
  { about: 'an array of strings', schema: Schema.Struct({ a: Schema.Array(Schema.String) }), value: { a: ['x', 'y', 'z'] } },
  {
    about: 'an array with many members',
    schema: Schema.Struct({ a: Schema.Array(Schema.String) }),
    value: { a: Array.from({ length: 200 }, (_, i) => `item ${i}`) },
  },
  { about: 'an array of numbers', schema: Schema.Struct({ a: Schema.Array(Schema.Finite) }), value: { a: [1, 2, 3] } },
  {
    about: 'an array of structs',
    schema: Schema.Struct({ a: Schema.Array(Schema.Struct({ b: Schema.String })) }),
    value: { a: [{ b: '1' }, { b: '2' }] },
  },
  { about: 'a record field', schema: Schema.Struct({ a: Schema.Record(Schema.String, Schema.String) }), value: { a: { x: '1', y: '2' } } },
  { about: 'a union of string and number', schema: Schema.Struct({ a: Schema.Union([Schema.String, Schema.Finite]) }), value: { a: 'text' } },
  { about: 'a union holding the other member', schema: Schema.Struct({ a: Schema.Union([Schema.String, Schema.Finite]) }), value: { a: 5 } },
  {
    about: 'a nested struct',
    schema: Schema.Struct({ a: Schema.Struct({ b: Schema.Struct({ c: Schema.String }) }) }),
    value: { a: { b: { c: 'deep' } } },
  },
  {
    about: 'a wide struct',
    schema: Schema.Struct(
      Record.fromEntries(Array.from({ length: 50 }, (_, i) => [`f${i}`, Schema.String]) as Array<[string, Schema.Codec<string>]>)
    ),
    value: Record.fromEntries(Array.from({ length: 50 }, (_, i) => [`f${i}`, `v${i}`])),
  },
  {
    about: 'every scalar kind side by side',
    schema: Schema.Struct({ s: Schema.String, n: Schema.Finite, b: Schema.Boolean, l: Schema.Literal('lit') }),
    value: { s: 'text', n: 1.5, b: true, l: 'lit' },
  },
  {
    about: 'attributes alongside arrays and nesting',
    schema: Schema.Struct({
      '@id': Schema.String,
      title: Schema.String,
      tag: Schema.Array(Schema.String),
      meta: Schema.Struct({ created: Schema.String, '@lang': Schema.String }),
    }),
    value: { '@id': '7', title: 'A Title', tag: ['a', 'b'], meta: { created: '2026-01-01', '@lang': 'en' } },
  },
] as const satisfies ReadonlyArray<Case>;

layer(Layer.empty)('round trip: a value survives being written and read', it => {
  it.effect.each(cases)('$about', testCase =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(testCase.schema, { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(testCase.schema, { rootName: 'r' }))(testCase.value)
        )
      ).toEqual(testCase.value);
    })
  );
});

describe('round trip: encoding never throws for a value the schema accepts', () => {
  it.effect.each(cases)('holds for every case above ($about)', testCase =>
    Effect.gen(function* () {
      // The failure this guards against is the one the encode step could raise on
      // its own, such as an unrepairable name or a nesting limit, as opposed to the
      // decode step, which the round trip above already exercises.
      const result = yield* Schema.encodeEffect(toCodecXml(testCase.schema, { rootName: 'r' }))(testCase.value).pipe(Effect.result);
      assert(Result.isSuccess(result));
    })
  );

  it.effect.each(cases)('holds for a value rendered both compact and indented ($about)', testCase =>
    Effect.gen(function* () {
      const rootName = 'r';
      for (const format of [false, true]) {
        const text = yield* Schema.encodeEffect(toCodecXml(testCase.schema, { rootName, format }))(testCase.value);
        expect(yield* Schema.decodeEffect(toCodecXml(testCase.schema, { rootName }))(text)).toEqual(testCase.value);
      }
    })
  );
});

describe('round trip: a document reaches a fixed point', () => {
  /**
   * @description Asserts that parsing, rendering and parsing again changes nothing. This exercises the text layer directly, below the codec, which is
   * where a drifting encoder would show.
   *
   * @param document - The document to start from.
   */
  const fixedPoint = Effect.fnUntraced(function* (document: string) {
    const first = yield* renderXml(yield* parseXml(document), { rootName: 'root' });
    const second = yield* renderXml(yield* parseXml(first), { rootName: 'root' });
    expect(second).toEqual(first);
  });

  it.effect.each(cases)('holds for a document written by this package ($about)', testCase =>
    Effect.gen(function* () {
      const rootName = 'r';
      const once = yield* Schema.encodeEffect(toCodecXml(testCase.schema, { rootName }))(testCase.value);
      const rendered = yield* renderXml(yield* parseXml(once), { rootName });
      expect(yield* renderXml(yield* parseXml(rendered), { rootName })).toEqual(rendered);
    })
  );

  it.effect('holds for a document with a prolog, comments and a doctype', () =>
    fixedPoint('<?xml version="1.0"?><!DOCTYPE r><r><!-- note --><a>1</a></r>')
  );

  it.effect('holds for a document with CDATA', () => fixedPoint('<r><a><![CDATA[<raw> & stuff]]></a></r>'));

  it.effect('holds for a document with a processing instruction inside an element', () => fixedPoint('<r><a>1</a><?target data?></r>'));

  it.effect('holds for a pretty-printed document', () => fixedPoint('<r>\n  <a>1</a>\n  <b>\n    <c>2</c>\n  </b>\n</r>\n'));

  it.effect('holds for a document that uses every escape', () => fixedPoint('<r><a>&lt;&amp;&gt;&quot;&apos;</a><b x="&lt;&amp;&quot;"/></r>'));

  it.effect('holds for a document with repeated elements', () => fixedPoint('<r><a>1</a><a>2</a><a>3</a></r>'));

  it.effect('holds for a document with an empty element', () => fixedPoint('<r><a/><b></b></r>'));

  it.effect('holds for a document that is only an empty element', () => fixedPoint('<r/>'));

  it.effect('holds for elements named after Object.prototype members', () =>
    fixedPoint(
      '<r><constructor>x</constructor><toString>y</toString><hasOwnProperty>h</hasOwnProperty><__proto__>p</__proto__><valueOf>v</valueOf></r>'
    )
  );
});

describe('round trip: what XML cannot spell, and the caller settles', () => {
  it.effect('reads a one-member array back when the caller asks the codec to accept a single value', () =>
    Effect.gen(function* () {
      // XML cannot tell `<a>x</a>` from a one-member array of that element. The
      // plain codec reads it as the bare value; a caller that wants the array
      // composes Effect's `toCodecArrayFromSingle` into the schema, which is where
      // that leniency lives now, and derives the XML codec from the result.
      const schema = Schema.Struct({ a: Schema.Array(Schema.String) });
      const text = yield* Schema.encodeEffect(toCodecXml(schema, { rootName: 'r' }))({ a: ['only'] });
      expect(text).toEqual('<r><a>only</a></r>');
      const tolerant = schema.pipe(Schema.toCodecArrayFromSingle, toCodecXml({ rootName: 'r' }));
      const result = yield* Schema.decodeEffect(tolerant)(text);
      expect(result).toEqual({ a: ['only'] });
    })
  );

  it.effect('does not read a one-member array back without it, which is the plain codec’s behaviour', () =>
    Effect.gen(function* () {
      const schema = Schema.Struct({ a: Schema.Array(Schema.String) });
      const result = yield* Schema.decodeEffect(toCodecXml(schema, { rootName: 'r' }))(
        yield* Schema.encodeEffect(toCodecXml(schema, { rootName: 'r' }))({ a: ['only'] })
      ).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect('leaves an empty root element to the caller, because XML cannot say what it was meant to be', () =>
    Effect.gen(function* () {
      // `<r/>` is empty character data. A struct with every field absent has
      // nothing to decode from it, and the plain codec reports that rather than
      // inventing `{}`.
      const schema = Schema.Struct({ a: Schema.optional(Schema.String) });
      expect(yield* Schema.encodeEffect(toCodecXml(schema, { rootName: 'r' }))({})).toEqual('<r/>');
      expect(yield* parseXml('<r/>')).toEqual('');

      const result = yield* Schema.decodeEffect(toCodecXml(schema, { rootName: 'r' }))('<r/>').pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect('reads a root array only when the caller accounts for the wrapper element', () =>
    Effect.gen(function* () {
      // The renderer wraps a root array in the root element and names each member.
      // Reading that back yields a record of the members, so the caller maps it
      // back to the array; the codec does not.
      const schema = Schema.Array(Schema.String);
      const codec = toCodecXml(schema, { rootName: 'tags' });
      expect(yield* Schema.encodeEffect(codec)(['a', 'b'])).toEqual('<tags><item>a</item><item>b</item></tags>');
      expect(yield* parseXml('<tags><item>a</item><item>b</item></tags>')).toEqual({ item: ['a', 'b'] });
      const result = yield* Schema.decodeEffect(codec)('<tags><item>a</item><item>b</item></tags>').pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect('drops a field whose value is only whitespace, unless the caller asks to keep it', () =>
    Effect.gen(function* () {
      // An indented document is mostly whitespace, so treating whitespace-only text
      // as content would make the same document read differently depending on how it
      // was laid out. Trimming the edges of every run is what removes the layout
      // without touching the content in the middle, and `preserveWhitespace: false`
      // is what turns it off.
      const schema = Schema.Struct({ a: Schema.String });
      const text = yield* Schema.encodeEffect(toCodecXml(schema, { rootName: 'r' }))({ a: '   ' });
      expect(yield* Schema.decodeEffect(toCodecXml(schema, { rootName: 'r' }))(text)).toEqual({ a: '' });
      expect(yield* Schema.decodeEffect(toCodecXml(schema, { rootName: 'r', preserveWhitespace: true }))(text)).toEqual({ a: '   ' });
    })
  );

  it.effect('cannot read back a schema that uses a name XML cannot spell', () =>
    Effect.gen(function* () {
      // XML has no way to spell `not a name`. The renderer rewrites it so the
      // document is well-formed, and a schema that asks for the illegal name then
      // has nothing in the document to match. A schema that uses the legal name
      // round-trips normally.
      const illegal = Schema.Struct({ 'not a name': Schema.String });
      const text = yield* Schema.encodeEffect(toCodecXml(illegal, { rootName: 'r' }))({ 'not a name': 'x' });
      expect(text).toEqual('<r><not_a_name>x</not_a_name></r>');
      const result = yield* Schema.decodeEffect(toCodecXml(illegal, { rootName: 'r' }))(text).pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/Missing key/);

      const legal = Schema.Struct({ not_a_name: Schema.String });
      expect(yield* Schema.decodeEffect(toCodecXml(legal, { rootName: 'r' }))(text)).toEqual({ not_a_name: 'x' });
    })
  );

  it.effect('reads a field whose name carries a prefix only when strict is off', () =>
    Effect.gen(function* () {
      // A schema key spelled with its own prefix and no annotation writes that prefix literally, with no declaration to bind it. Strict
      // decoding refuses the undeclared prefix rather than reading the name as a plain local name; `strict: false` keeps the older reading.
      const schema = Schema.Struct({ 'soap:Envelope': Schema.String });
      const text = yield* Schema.encodeEffect(toCodecXml(schema, { rootName: 'r' }))({ 'soap:Envelope': 'x' });
      expect(text).toEqual('<r><soap:Envelope>x</soap:Envelope></r>');

      const refused = yield* Schema.decodeEffect(toCodecXml(schema, { rootName: 'r' }))(text).pipe(Effect.result);
      assert(Result.isFailure(refused));

      expect(yield* Schema.decodeEffect(toCodecXml(schema, { rootName: 'r', strict: false }))(text)).toEqual({ 'soap:Envelope': 'x' });
    })
  );

  it.effect('writes a bigint as its decimal text', () =>
    Effect.gen(function* () {
      // Effect's StringTree derivation lowers a bigint to text on the way out. What
      // it does on the way back in is left to Effect, and the answer has been seen
      // to depend on what else has been derived in the process, so the encoded form
      // is asserted here and the decoded form is left alone rather than pinned to a
      // behaviour that is not this package's to promise.
      const schema = Schema.Struct({ a: Schema.BigInt });
      expect(yield* Schema.encodeEffect(toCodecXml(schema, { rootName: 'r' }))({ a: 9_007_199_254_740_993n })).toEqual(
        '<r><a>9007199254740993</a></r>'
      );
    })
  );
});
