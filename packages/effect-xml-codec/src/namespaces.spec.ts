/**
 * @description Specs for the namespace layer: annotating a schema node with `xmlNamespace` places its element in that namespace, and a document
 * written with any prefix for the same URI decodes back to the same value.
 */

import { describe, expect, it, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

import { toCodecXml } from '#/codec.ts';

const SOAP = 'http://schemas.xmlsoap.org/soap/envelope/';
const AUTH = 'urn:auth';
const SHOP = 'urn:shop';

layer(Layer.empty)('namespaces: encode', it => {
  const Envelope = Schema.Struct({
    Header: Schema.optional(
      Schema.Struct({ Token: Schema.String.annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }).annotate({ xmlNamespace: SOAP, xmlPrefix: 'soap' })
    ),
    Body: Schema.Struct({ GetPrice: Schema.Struct({ item: Schema.String }).annotate({ xmlNamespace: SHOP }) }).annotate({
      xmlNamespace: SOAP,
      xmlPrefix: 'soap',
    }),
  }).annotate({ xmlNamespace: SOAP, xmlPrefix: 'soap' });

  const value = { Header: { Token: 'abc' }, Body: { GetPrice: { item: 'widget' } } };
  const codec = toCodecXml(Envelope, { rootName: 'Envelope' });

  it.effect('writes the annotated prefixes and the declarations they need', () =>
    Effect.gen(function* () {
      expect(yield* Schema.encodeEffect(codec)(value)).toBe(
        `<soap:Envelope xmlns:soap="${SOAP}">` +
          '<soap:Header><auth:Token xmlns:auth="urn:auth">abc</auth:Token></soap:Header>' +
          `<soap:Body><GetPrice xmlns="${SHOP}"><item>widget</item></GetPrice></soap:Body>` +
          '</soap:Envelope>'
      );
    })
  );

  it.effect('round-trips the value', () =>
    Effect.gen(function* () {
      expect(yield* Schema.decodeEffect(codec)(yield* Schema.encodeEffect(codec)(value))).toEqual(value);
    })
  );

  it.effect('reads a document that binds the same URI to a different prefix', () =>
    Effect.gen(function* () {
      const text = String.replace('xmlns:soap=', 'xmlns:s=')(String.replaceAll('soap:', 's:')(yield* Schema.encodeEffect(codec)(value)));
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );
});

describe('namespaces: default namespace and attributes', () => {
  it.effect('writes an omitted prefix as the default namespace', () =>
    Effect.gen(function* () {
      const Note = Schema.Struct({ title: Schema.String, body: Schema.String }).annotate({ xmlNamespace: 'urn:notes' });
      const codec = toCodecXml(Note, { rootName: 'note' });
      expect(yield* Schema.encodeEffect(codec)({ title: 'Hi', body: 'there' })).toBe(
        '<note xmlns="urn:notes"><title>Hi</title><body>there</body></note>'
      );
      expect(yield* Schema.decodeEffect(codec)('<note xmlns="urn:notes"><title>Hi</title><body>there</body></note>')).toEqual({
        title: 'Hi',
        body: 'there',
      });
    })
  );

  it.effect('puts only an explicitly annotated attribute in a namespace', () =>
    Effect.gen(function* () {
      const Element = Schema.Struct({
        '@mustUnderstand': Schema.String.annotate({ xmlNamespace: SOAP, xmlPrefix: 'soap' }),
        '@id': Schema.String,
        value: Schema.String,
      }).annotate({ xmlNamespace: SOAP, xmlPrefix: 'soap' });
      const codec = toCodecXml(Element, { rootName: 'element' });
      const value = { '@mustUnderstand': '1', '@id': 'x', value: 'v' };
      expect(yield* Schema.encodeEffect(codec)(value)).toBe(
        `<soap:element xmlns:soap="${SOAP}" soap:mustUnderstand="1" id="x"><soap:value>v</soap:value></soap:element>`
      );
      expect(yield* Schema.decodeEffect(codec)(yield* Schema.encodeEffect(codec)(value))).toEqual(value);
    })
  );

  it.effect('declares an attribute prefix on the element that carries it', () =>
    Effect.gen(function* () {
      const META = 'urn:meta';
      const Note = Schema.Struct({ '@version': Schema.String.annotate({ xmlNamespace: META, xmlPrefix: 'meta' }), title: Schema.String }).annotate({
        xmlNamespace: 'urn:notes',
      });
      const codec = toCodecXml(Note, { rootName: 'note' });
      const value = { '@version': '1', title: 'Hi' };
      expect(yield* Schema.encodeEffect(codec)(value)).toBe(
        '<note xmlns="urn:notes" xmlns:meta="urn:meta" meta:version="1"><title>Hi</title></note>'
      );
      expect(yield* Schema.decodeEffect(codec)(yield* Schema.encodeEffect(codec)(value))).toEqual(value);
    })
  );

  it.effect('inherits the element namespace through an unannotated child but not to an attribute', () =>
    Effect.gen(function* () {
      const Element = Schema.Struct({ child: Schema.Struct({ grand: Schema.String }), '@id': Schema.String }).annotate({
        xmlNamespace: SOAP,
        xmlPrefix: 'soap',
      });
      const codec = toCodecXml(Element, { rootName: 'element' });
      expect(yield* Schema.encodeEffect(codec)({ child: { grand: 'x' }, '@id': '7' })).toBe(
        `<soap:element xmlns:soap="${SOAP}" id="7"><soap:child><soap:grand>x</soap:grand></soap:child></soap:element>`
      );
    })
  );
});

describe('namespaces: failures', () => {
  it.effect('refuses a key that already carries a prefix and an annotation', () =>
    Effect.sync(() => {
      expect(() => toCodecXml(Schema.Struct({ 'a:b': Schema.String.annotate({ xmlNamespace: SOAP, xmlPrefix: 'soap' }) }))).toThrow(
        /already carries a prefix/
      );
    })
  );

  it.effect('keeps the same local name in two namespaces when it is nested differently', () =>
    Effect.gen(function* () {
      const clash = Schema.Struct({
        a: Schema.Struct({ title: Schema.String.annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }),
        b: Schema.Struct({ title: Schema.String.annotate({ xmlNamespace: SHOP, xmlPrefix: 'shop' }) }),
      });
      const codec = toCodecXml(clash, { rootName: 'root' });
      const value = { a: { title: 'x' }, b: { title: 'y' } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toBe(`<root><a><auth:title xmlns:auth="${AUTH}">x</auth:title></a><b><shop:title xmlns:shop="${SHOP}">y</shop:title></b></root>`);
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('refuses an attribute namespace without a prefix', () =>
    Effect.sync(() => {
      expect(() => toCodecXml(Schema.Struct({ '@id': Schema.String.annotate({ xmlNamespace: AUTH }) }))).toThrow(/needs xmlPrefix/);
    })
  );

  it.effect('leaves an unannotated schema byte-for-byte as before', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ 'soap:Envelope': Schema.String }), { rootName: 'root' });
      expect(yield* Schema.encodeEffect(codec)({ 'soap:Envelope': 'x' })).toBe('<root><soap:Envelope>x</soap:Envelope></root>');
    })
  );
});

describe('namespaces: a repeated element', () => {
  const ITEMS = 'urn:items';

  const codec = toCodecXml(
    Schema.Struct({
      lineItems: Schema.Array(Schema.Struct({ value: Schema.String })).annotate({ xmlNamespace: ITEMS, xmlPrefix: 'i', xmlName: 'Item' }),
    }),
    { rootName: 'root' }
  );

  it.effect('resolves a prefix each repeated element declares on itself', () =>
    Effect.gen(function* () {
      const text =
        `<root>` +
        `<i:Item xmlns:i="${ITEMS}"><i:value xmlns:i="${ITEMS}">a</i:value></i:Item>` +
        `<i:Item xmlns:i="${ITEMS}"><i:value xmlns:i="${ITEMS}">b</i:value></i:Item>` +
        `</root>`;
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual({ lineItems: [{ value: 'a' }, { value: 'b' }] });
    })
  );

  it.effect('reads a single occurrence as the one-member array', () =>
    Effect.gen(function* () {
      expect(yield* Schema.decodeEffect(codec)(`<root><i:Item xmlns:i="${ITEMS}"><i:value xmlns:i="${ITEMS}">a</i:value></i:Item></root>`)).toEqual({
        lineItems: [{ value: 'a' }],
      });
    })
  );
});

describe('namespaces: strict decoding', () => {
  const Envelope = Schema.Struct({
    Header: Schema.Struct({ Token: Schema.String.annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }).annotate({
      xmlNamespace: SOAP,
      xmlPrefix: 'soap',
    }),
    Body: Schema.Struct({ GetPrice: Schema.Struct({ item: Schema.String }).annotate({ xmlNamespace: SHOP }) }).annotate({
      xmlNamespace: SOAP,
      xmlPrefix: 'soap',
    }),
  }).annotate({ xmlNamespace: SOAP, xmlPrefix: 'soap' });

  it.effect('refuses a document whose root element name is not the codec root name', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ a: Schema.String }), { rootName: 'r' });
      const result = yield* Schema.decodeEffect(codec)('<wrong><a>x</a></wrong>').pipe(Effect.result);
      expect(Result.isFailure(result)).toBe(true);
      if (Result.isFailure(result)) expect(result.failure.message).toMatch(/root element/);
    })
  );

  it.effect('refuses a root element in the wrong namespace', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Envelope, { rootName: 'Envelope' });
      const doc =
        `<Envelope xmlns="urn:other"><soap:Header xmlns:soap="${SOAP}"><a:Token xmlns:a="${AUTH}">abc</a:Token></soap:Header>` +
        `<soap:Body><GetPrice xmlns="${SHOP}"><item>widget</item></GetPrice></soap:Body></Envelope>`;
      const result = yield* Schema.decodeEffect(codec)(doc).pipe(Effect.result);
      expect(Result.isFailure(result)).toBe(true);
      if (Result.isFailure(result)) expect(result.failure.message).toMatch(/namespace/);
    })
  );

  it.effect('refuses a document with no namespace bindings against a namespaced schema', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Envelope, { rootName: 'Envelope' });
      const doc = '<Envelope><Header><Token>abc</Token></Header><Body><GetPrice><item>widget</item></GetPrice></Body></Envelope>';
      const result = yield* Schema.decodeEffect(codec)(doc).pipe(Effect.result);
      expect(Result.isFailure(result)).toBe(true);
      if (Result.isFailure(result)) expect(result.failure.message).toMatch(/root element|namespace/);
    })
  );

  it.effect('refuses an element bound to the wrong namespace URI', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ author: Schema.Struct({ name: Schema.String }).annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }),
        { rootName: 'feed' }
      );
      const result = yield* Schema.decodeEffect(codec)('<feed><q:author xmlns:q="urn:other"><q:name>Ada</q:name></q:author></feed>').pipe(
        Effect.result
      );
      expect(Result.isFailure(result)).toBe(true);
      if (Result.isFailure(result)) expect(result.failure.message).toMatch(/namespace/);
    })
  );

  it.effect('refuses an undeclared namespace prefix', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ author: Schema.Struct({ name: Schema.String }).annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }),
        { rootName: 'feed' }
      );
      const result = yield* Schema.decodeEffect(codec)('<feed><q:author><q:name>Ada</q:name></q:author></feed>').pipe(Effect.result);
      expect(Result.isFailure(result)).toBe(true);
      if (Result.isFailure(result)) expect(result.failure.message).toMatch(/undeclared|Undeclared/);
    })
  );

  it.effect('refuses two attributes with the same expanded name', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ '@id': Schema.String.annotate({ xmlNamespace: 'urn:meta', xmlPrefix: 'meta' }), a: Schema.String }), {
        rootName: 'r',
      });
      const result = yield* Schema.decodeEffect(codec)('<r xmlns:a="urn:meta" xmlns:b="urn:meta" a:id="1" b:id="2"><a>x</a></r>').pipe(Effect.result);
      expect(Result.isFailure(result)).toBe(true);
      if (Result.isFailure(result)) expect(result.failure.message).toMatch(/duplicate/i);
    })
  );

  it.effect('refuses two elements with the same expanded name for a single field', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ payload: Schema.String.annotate({ xmlNamespace: 'urn:shared', xmlPrefix: 's' }) }), { rootName: 'r' });
      const result = yield* Schema.decodeEffect(codec)(
        '<r xmlns:a="urn:shared" xmlns:b="urn:shared"><a:payload>1</a:payload><b:payload>2</b:payload></r>'
      ).pipe(Effect.result);
      expect(Result.isFailure(result)).toBe(true);
    })
  );

  it.effect('merges repeated elements that arrive under different prefixes for one URI into an array field', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ item: Schema.Array(Schema.String).annotate({ xmlNamespace: 'urn:items', xmlPrefix: 'i' }) }), {
        rootName: 'r',
      });
      expect(yield* Schema.decodeEffect(codec)('<r xmlns:a="urn:items" xmlns:b="urn:items"><a:item>1</a:item><b:item>2</b:item></r>')).toEqual({
        item: ['1', '2'],
      });
    })
  );

  it.effect('reads the lenient documents again when strict is turned off', () =>
    Effect.gen(function* () {
      const plain = toCodecXml(Schema.Struct({ a: Schema.String }), { rootName: 'r', strict: false });
      expect(yield* Schema.decodeEffect(plain)('<wrong><a>x</a></wrong>')).toEqual({ a: 'x' });

      const codec = toCodecXml(
        Schema.Struct({ author: Schema.Struct({ name: Schema.String }).annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }),
        { rootName: 'feed', strict: false }
      );
      expect(yield* Schema.decodeEffect(codec)('<feed><q:author xmlns:q="urn:other"><q:name>Ada</q:name></q:author></feed>')).toEqual({
        author: { name: 'Ada' },
      });
      expect(yield* Schema.decodeEffect(codec)('<feed><q:author><q:name>Ada</q:name></q:author></feed>')).toEqual({ author: { name: 'Ada' } });
      expect(yield* Schema.decodeEffect(codec)('<feed><author><name>Ada</name></author></feed>')).toEqual({ author: { name: 'Ada' } });
    })
  );

  it.effect('still refuses duplicate expanded attributes when strict is turned off', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ '@id': Schema.String.annotate({ xmlNamespace: 'urn:meta', xmlPrefix: 'meta' }), a: Schema.String }), {
        rootName: 'r',
        strict: false,
      });
      const result = yield* Schema.decodeEffect(codec)('<r xmlns:a="urn:meta" xmlns:b="urn:meta" a:id="1" b:id="2"><a>x</a></r>').pipe(Effect.result);
      expect(Result.isFailure(result)).toBe(true);
    })
  );

  it.effect('refuses a default-namespaced root in a foreign namespace', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ payload: Schema.String.annotate({ xmlNamespace: 'urn:item', xmlPrefix: 'p' }) }).annotate({ xmlNamespace: 'urn:doc' }),
        { rootName: 'doc' }
      );
      const result = yield* Schema.decodeEffect(codec)('<doc xmlns="urn:foreign"><p:payload xmlns:p="urn:item">hello</p:payload></doc>').pipe(
        Effect.result
      );
      expect(Result.isFailure(result)).toBe(true);
      if (Result.isFailure(result)) expect(result.failure.message).toMatch(/Root element "doc" is in namespace "urn:foreign"/);
    })
  );

  it.effect('refuses a default-namespaced root with no namespace binding', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ payload: Schema.String.annotate({ xmlNamespace: 'urn:item', xmlPrefix: 'p' }) }).annotate({ xmlNamespace: 'urn:doc' }),
        { rootName: 'doc' }
      );
      const result = yield* Schema.decodeEffect(codec)('<doc><p:payload xmlns:p="urn:item">hello</p:payload></doc>').pipe(Effect.result);
      expect(Result.isFailure(result)).toBe(true);
      if (Result.isFailure(result)) expect(result.failure.message).toMatch(/Root element "doc" has no namespace/);
    })
  );

  it.effect('refuses a namespaced root against a schema that annotates none', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ a: Schema.String }), { rootName: 'r' });
      for (const document of ['<p:r xmlns:p="urn:foreign"><a>x</a></p:r>', '<r xmlns="urn:foreign"><a>x</a></r>']) {
        const result = yield* Schema.decodeEffect(codec)(document).pipe(Effect.result);
        expect(Result.isFailure(result)).toBe(true);
      }
    })
  );

  it.effect('refuses a repeated element whose later member redeclares another namespace', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ item: Schema.Array(Schema.String).annotate({ xmlNamespace: 'urn:items' }) }), { rootName: 'root' });
      for (const document of [
        '<root><item xmlns="urn:items">1</item><item xmlns="urn:other">2</item></root>',
        '<root><item xmlns="urn:items">1</item><item xmlns="">2</item></root>',
      ]) {
        const result = yield* Schema.decodeEffect(codec)(document).pipe(Effect.result);
        expect(Result.isFailure(result)).toBe(true);
        if (Result.isFailure(result)) expect(result.failure.message).toMatch(/\["item"\]/);
      }
    })
  );

  it.effect('refuses a repeated element whose later member rebinds its prefix to another namespace', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ item: Schema.Array(Schema.String).annotate({ xmlNamespace: 'urn:items', xmlPrefix: 'i' }) }), {
        rootName: 'root',
      });
      const result = yield* Schema.decodeEffect(codec)(
        '<root><i:item xmlns:i="urn:items">1</i:item><i:item xmlns:i="urn:other">2</i:item></root>'
      ).pipe(Effect.result);
      expect(Result.isFailure(result)).toBe(true);
    })
  );

  it.effect('keeps repeated elements in document order across interleaved prefixes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ item: Schema.Array(Schema.String).annotate({ xmlNamespace: 'urn:items', xmlPrefix: 'i' }) }), {
        rootName: 'root',
      });
      expect(
        yield* Schema.decodeEffect(codec)(
          '<root><a:item xmlns:a="urn:items">1</a:item><b:item xmlns:b="urn:items">2</b:item><a:item xmlns:a="urn:items">3</a:item></root>'
        )
      ).toEqual({ item: ['1', '2', '3'] });
    })
  );

  it.effect('round-trips fields named toString and constructor', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ toString: Schema.String, constructor: Schema.String }), { rootName: 'r' });
      const value = { toString: 'a', constructor: 'b' };
      expect(yield* Schema.decodeEffect(codec)(yield* Schema.encodeEffect(codec)(value))).toEqual(value);
    })
  );
});
