/**
 * @description Specs for the namespace layer: annotating a schema node with `xmlNamespace` places its element in that namespace, and a document
 * written with any prefix for the same URI decodes back to the same value.
 */

import { describe, expect, it, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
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
