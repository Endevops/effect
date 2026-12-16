import { assert, describe, expect, it, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import * as Function from 'effect/Function';
import * as Layer from 'effect/Layer';
import * as Logger from 'effect/Logger';
import * as Record from 'effect/Record';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';

import type { XmlValue } from '#/xml-value.ts';

import { toCodecXml } from '#/codec.ts';
import { normalizePlainValue } from '#/plain-value.ts';

layer(Layer.empty)('toCodecXml() - the codec', it => {
  it.effect('returns a Schema whose encoded side is XML text', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ a: Schema.String }), { rootName: 'r' });
      expect(yield* Schema.encodeEffect(codec)({ a: 'x' })).toEqual('<r><a>x</a></r>');
      expect(yield* Schema.decodeEffect(codec)('<r><a>x</a></r>')).toEqual({ a: 'x' });
      expect(yield* Schema.encodeEffect(codec)({ a: 'x' })).toEqual('<r><a>x</a></r>');
      expect(yield* Schema.decodeEffect(codec)('<r><a>x</a></r>')).toEqual({ a: 'x' });
    })
  );

  it.effect('lowers every scalar to its text form in the document', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ s: Schema.String, n: Schema.Finite, b: Schema.Boolean, l: Schema.Literal('lit') }), { rootName: 'r' });
      expect(yield* Schema.encodeEffect(codec)({ s: 'text', n: 1.5, b: false, l: 'lit' })).toEqual(
        '<r><s>text</s><n>1.5</n><b>false</b><l>lit</l></r>'
      );
    })
  );

  it.effect('names the root from the schema identifier when no option is given', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }).annotate({ identifier: 'book' }));
      expect(yield* Schema.encodeEffect(codec)({ title: 'Dune' })).toEqual('<book><title>Dune</title></book>');
    })
  );

  it.effect('names the root from the title annotation when there is no identifier', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }).annotate({ title: 'Book' }));
      expect(yield* Schema.encodeEffect(codec)({ title: 'Dune' })).toEqual('<Book><title>Dune</title></Book>');
    })
  );

  it.effect('falls back to root when the schema carries no name', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ a: Schema.String }));
      expect(yield* Schema.encodeEffect(codec)({ a: 'x' })).toEqual('<root><a>x</a></root>');
    })
  );

  it.effect('keeps an @-prefixed key as an attribute and #text as character data', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ '@href': Schema.String, '#text': Schema.String }), { rootName: 'a' });
      const value = { '@href': '/a', '#text': 'link' };
      expect(yield* Schema.encodeEffect(codec)(value)).toEqual('<a href="/a">link</a>');
      expect(yield* Schema.decodeEffect(codec)('<a href="/a">link</a>')).toEqual(value);
    })
  );
});

layer(Layer.empty)('toCodecXml() - dual API', it => {
  const Book = Schema.Struct({ '@id': Schema.String, title: Schema.String }).annotate({ identifier: 'book' });
  const value = { '@id': '1', title: 'Dune' };
  const text = '<book id="1"><title>Dune</title></book>';

  it.effect('writes the codec data-first from a schema and options', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Book, { rootName: 'book' });
      expect(yield* Schema.encodeEffect(codec)(value)).toEqual(text);
    })
  );

  it.effect('writes the codec data-last from options in a pipe', () =>
    Effect.gen(function* () {
      const codec = Function.pipe(Book, toCodecXml({ rootName: 'book' }));
      expect(yield* Schema.encodeEffect(codec)(value)).toEqual(text);
    })
  );

  it.effect('writes the codec data-last with no options, naming the root from the schema', () =>
    Effect.gen(function* () {
      const codec = Function.pipe(Book, toCodecXml());
      expect(yield* Schema.encodeEffect(codec)(value)).toEqual(text);
    })
  );

  it.effect('writes the codec data-last from an empty options call', () =>
    Effect.gen(function* () {
      const codec = toCodecXml()(Schema.Struct({ a: Schema.String }));
      expect(yield* Schema.encodeEffect(codec)({ a: 'x' })).toEqual('<root><a>x</a></root>');
    })
  );
});

layer(Layer.empty)('toCodecXml() - schema shapes through the document', it => {
  it.effect('handles a number field, as decimal text', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.Finite }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.Finite }), { rootName: 'r' }))({ a: 1.5 })
        )
      ).toEqual({ a: 1.5 });
    })
  );

  it.effect('handles an integer field', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.Int }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.Int }), { rootName: 'r' }))({ a: 42 })
        )
      ).toEqual({ a: 42 });
    })
  );

  it.effect('handles a boolean field', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.Boolean }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.Boolean }), { rootName: 'r' }))({ a: false })
        )
      ).toEqual({ a: false });
    })
  );

  it.effect('handles a null field', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.Null }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.Null }), { rootName: 'r' }))({ a: null })
        )
      ).toEqual({ a: null });
    })
  );

  it.effect('handles a nullable field holding a value', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.NullOr(Schema.String) }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.NullOr(Schema.String) }), { rootName: 'r' }))({ a: 'x' })
        )
      ).toEqual({ a: 'x' });
    })
  );

  it.effect('handles a literal field', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.Literal('fixed') }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.Literal('fixed') }), { rootName: 'r' }))({ a: 'fixed' })
        )
      ).toEqual({ a: 'fixed' });
    })
  );

  it.effect('handles a transformed field, through the transformation', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.Finite }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.Finite }), { rootName: 'r' }))({ a: 42 })
        )
      ).toEqual({ a: 42 });
    })
  );

  it.effect('handles an optional field that is present', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.optional(Schema.String) }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.optional(Schema.String) }), { rootName: 'r' }))({ a: 'x' })
        )
      ).toEqual({ a: 'x' });
    })
  );

  it.effect('handles a nested struct', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.Struct({ b: Schema.String }) }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.Struct({ b: Schema.String }) }), { rootName: 'r' }))({ a: { b: 'x' } })
        )
      ).toEqual({ a: { b: 'x' } });
    })
  );

  it.effect('handles one sub-schema shared by two sibling elements', () =>
    Effect.gen(function* () {
      const Shared = Schema.Struct({ c: Schema.String });
      const schema = Schema.Struct({ b: Shared, d: Shared });
      const value = { b: { c: 'text' }, d: { c: 'other text' } };
      const codec = toCodecXml(schema, { rootName: 'a' });
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<a><b><c>text</c></b><d><c>other text</c></d></a>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('handles a shared sub-schema with an attribute', () =>
    Effect.gen(function* () {
      const Shared = Schema.Struct({ '@id': Schema.String, c: Schema.String });
      const schema = Schema.Struct({ b: Shared, d: Shared });
      const value = { b: { '@id': '1', c: 'text' }, d: { '@id': '2', c: 'other text' } };
      const codec = toCodecXml(schema, { rootName: 'a' });
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<a><b id="1"><c>text</c></b><d id="2"><c>other text</c></d></a>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('handles a shared sub-schema in a prefixed namespace', () =>
    Effect.gen(function* () {
      const Shared = Schema.Struct({ c: Schema.String }).annotate({ xmlNamespace: 'urn:shared', xmlPrefix: 's' });
      const schema = Schema.Struct({ b: Shared, d: Shared });
      const value = { b: { c: 'text' }, d: { c: 'other text' } };
      const codec = toCodecXml(schema, { rootName: 'a' });
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<a><s:b xmlns:s="urn:shared"><s:c>text</s:c></s:b><s:d xmlns:s="urn:shared"><s:c>other text</s:c></s:d></a>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('handles a shared sub-schema in the default namespace', () =>
    Effect.gen(function* () {
      const Shared = Schema.Struct({ c: Schema.String }).annotate({ xmlNamespace: 'urn:shared' });
      const schema = Schema.Struct({ b: Shared, d: Shared });
      const value = { b: { c: 'text' }, d: { c: 'other text' } };
      const codec = toCodecXml(schema, { rootName: 'a' });
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<a><b xmlns="urn:shared"><c>text</c></b><d xmlns="urn:shared"><c>other text</c></d></a>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('handles a shared sub-schema renamed with xmlName', () =>
    Effect.gen(function* () {
      const Shared = Schema.Struct({ c: Schema.String.annotate({ xmlName: 'value' }) });
      const schema = Schema.Struct({ b: Shared, d: Shared });
      const value = { b: { c: 'text' }, d: { c: 'other text' } };
      const codec = toCodecXml(schema, { rootName: 'a' });
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<a><b><value>text</value></b><d><value>other text</value></d></a>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('handles a shared sub-schema with an attribute, a namespace, and a rename', () =>
    Effect.gen(function* () {
      const Shared = Schema.Struct({ '@id': Schema.String.annotate({ xmlName: 'ID' }), c: Schema.String.annotate({ xmlName: 'value' }) }).annotate({
        xmlNamespace: 'urn:shared',
        xmlPrefix: 's',
      });
      const schema = Schema.Struct({ b: Shared, d: Shared });
      const value = { b: { '@id': '1', c: 'text' }, d: { '@id': '2', c: 'other text' } };
      const codec = toCodecXml(schema, { rootName: 'a' });
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual(
        '<a><s:b xmlns:s="urn:shared" ID="1"><s:value>text</s:value></s:b><s:d xmlns:s="urn:shared" ID="2"><s:value>other text</s:value></s:d></a>'
      );
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('handles an array field with two or more members', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.Array(Schema.String) }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.Array(Schema.String) }), { rootName: 'r' }))({ a: ['x', 'y'] })
        )
      ).toEqual({ a: ['x', 'y'] });
    })
  );

  it.effect('handles an array of structs with two or more members', () =>
    Effect.gen(function* () {
      const schema = Schema.Struct({ a: Schema.Array(Schema.Struct({ b: Schema.String })) });
      expect(
        yield* Schema.decodeEffect(toCodecXml(schema, { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(schema, { rootName: 'r' }))({ a: [{ b: '1' }, { b: '2' }] })
        )
      ).toEqual({ a: [{ b: '1' }, { b: '2' }] });
    })
  );

  it.effect('handles a record field', () =>
    Effect.gen(function* () {
      expect(
        yield* Schema.decodeEffect(toCodecXml(Schema.Struct({ a: Schema.Record(Schema.String, Schema.String) }), { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(Schema.Struct({ a: Schema.Record(Schema.String, Schema.String) }), { rootName: 'r' }))({
            a: { x: '1', y: '2' },
          })
        )
      ).toEqual({ a: { x: '1', y: '2' } });
    })
  );

  it.effect('handles a union field', () =>
    Effect.gen(function* () {
      const schema = Schema.Struct({ a: Schema.Union([Schema.String, Schema.Finite]) });
      expect(
        yield* Schema.decodeEffect(toCodecXml(schema, { rootName: 'r' }))(
          yield* Schema.encodeEffect(toCodecXml(schema, { rootName: 'r' }))({ a: 'text' })
        )
      ).toEqual({ a: 'text' });
      expect(
        yield* Schema.decodeEffect(toCodecXml(schema, { rootName: 'r' }))(yield* Schema.encodeEffect(toCodecXml(schema, { rootName: 'r' }))({ a: 5 }))
      ).toEqual({ a: 5 });
    })
  );

  it.effect('handles a recursive schema', () =>
    Effect.gen(function* () {
      interface Node {
        readonly label: string;
        readonly children?: ReadonlyArray<Node>;
      }
      // `children` is optional so a leaf can be written with no element of its own, and every node that does have one has
      // two children - a node with exactly one is a one-member array of structs, which XML cannot tell from the struct.
      const Node: Schema.Codec<Node> = Schema.suspend(() =>
        Schema.Struct({ label: Schema.String, children: Schema.Array(Node).pipe(Schema.optional) })
      ) as Schema.Codec<Node>;
      const value: Node = { label: 'a', children: [{ label: 'b' }, { label: 'c' }] };
      expect(
        yield* Schema.decodeEffect(toCodecXml(Node, { rootName: 'r' }))(yield* Schema.encodeEffect(toCodecXml(Node, { rootName: 'r' }))(value))
      ).toEqual(value);
    })
  );
});

layer(Layer.empty)('toCodecXml() - options', it => {
  it.effect('pretty-prints when asked', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ a: Schema.String }), { rootName: 'r', format: true });
      expect(yield* Schema.encodeEffect(codec)({ a: 'x' })).toEqual('<r>\n  <a>x</a>\n</r>\n');
    })
  );

  it.effect('keeps leading and trailing whitespace when asked on the way back in', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ a: Schema.String }), { rootName: 'r', preserveWhitespace: true });
      expect(yield* Schema.decodeEffect(codec)('<r><a>   </a></r>')).toEqual({ a: '   ' });
    })
  );
});

class ClassSchema extends Schema.Struct({
  title: Schema.String,
  entry: Schema.Struct({ author: Schema.Struct({ name: Schema.String }).annotate({ xmlNamespace: 'urn:auth', xmlPrefix: 'auth' }) }),
}).pipe(Schema.annotate({ xmlNamespace: 'http://www.w3.org/2005/Atom', xmlPrefix: 'atom', xmlName: 'feed' }), toCodecXml()) {}

class OpaqueClassSchema extends Schema.Opaque<OpaqueClassSchema, { readonly brand: unique symbol }>()(
  Schema.Struct({
    title: Schema.String,
    entry: Schema.Struct({ author: Schema.Struct({ name: Schema.String }).annotate({ xmlNamespace: 'urn:auth', xmlPrefix: 'auth' }) }),
  }).pipe(Schema.annotate({ xmlNamespace: 'http://www.w3.org/2005/Atom', xmlPrefix: 'atom', xmlName: 'feed' }), toCodecXml())
) {}

layer(Layer.empty)('toCodecXml() - namespaces', it => {
  const ATOM = 'http://www.w3.org/2005/Atom';
  const AUTH = 'urn:auth';

  it.effect('writes an element namespace as the default declaration', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }).annotate({ xmlNamespace: ATOM }), { rootName: 'feed' });
      expect(yield* Schema.encodeEffect(codec)({ title: 'Example' })).toEqual(`<feed xmlns="${ATOM}"><title>Example</title></feed>`);
    })
  );

  it.effect('writes a namespace with a custom prefix on the element', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }).annotate({ xmlNamespace: ATOM, xmlPrefix: 'atom' }), { rootName: 'feed' });
      expect(yield* Schema.encodeEffect(codec)({ title: 'Example' })).toEqual(
        `<atom:feed xmlns:atom="${ATOM}"><atom:title>Example</atom:title></atom:feed>`
      );
    })
  );

  it.effect('decodes a document whose namespace has no prefix', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }).annotate({ xmlNamespace: ATOM }), { rootName: 'feed' });
      expect(yield* Schema.decodeEffect(codec)(`<feed xmlns="${ATOM}"><title>Example</title></feed>`)).toEqual({ title: 'Example' });
    })
  );

  it.effect('decodes a document whose namespace uses the schema prefix', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }).annotate({ xmlNamespace: ATOM, xmlPrefix: 'atom' }), { rootName: 'feed' });
      expect(yield* Schema.decodeEffect(codec)(`<atom:feed xmlns:atom="${ATOM}"><atom:title>Example</atom:title></atom:feed>`)).toEqual({
        title: 'Example',
      });
    })
  );

  it.effect('encodes a document from a class schema', () =>
    Effect.gen(function* () {
      const codec = ClassSchema;
      const value = { title: 'Example', entry: { author: { name: 'Ada' } } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual(
        `<atom:feed xmlns:atom="${ATOM}"><atom:title>Example</atom:title><atom:entry><auth:author xmlns:auth="${AUTH}"><auth:name>Ada</auth:name></auth:author></atom:entry></atom:feed>`
      );
    })
  );

  it.effect('encodes a document from an opaque class schema', () =>
    Effect.gen(function* () {
      const codec = OpaqueClassSchema;
      const value = { title: 'Example', entry: { author: { name: 'Ada' } } } as OpaqueClassSchema;
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual(
        `<atom:feed xmlns:atom="${ATOM}"><atom:title>Example</atom:title><atom:entry><auth:author xmlns:auth="${AUTH}"><auth:name>Ada</auth:name></auth:author></atom:entry></atom:feed>`
      );
    })
  );

  it.effect('decodes a document from a class schema', () =>
    Effect.gen(function* () {
      const codec = ClassSchema;
      const value = { title: 'Example', entry: { author: { name: 'Ada' } } };
      const text = yield* Schema.decodeEffect(codec)(
        `<atom:feed xmlns:atom="${ATOM}"><atom:title>Example</atom:title><atom:entry><auth:author xmlns:auth="${AUTH}"><auth:name>Ada</auth:name></auth:author></atom:entry></atom:feed>`
      );
      expect(text).toEqual(value);
    })
  );

  it.effect('decodes a document from an opaque class schema', () =>
    Effect.gen(function* () {
      const codec = OpaqueClassSchema;
      const value = { title: 'Example', entry: { author: { name: 'Ada' } } };
      const text = yield* Schema.decodeEffect(codec)(
        `<atom:feed xmlns:atom="${ATOM}"><atom:title>Example</atom:title><atom:entry><auth:author xmlns:auth="${AUTH}"><auth:name>Ada</auth:name></auth:author></atom:entry></atom:feed>`
      );
      expect(text).toEqual(value);
    })
  );

  it.effect('encodes and decodes nested namespaces', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({
          title: Schema.String,
          entry: Schema.Struct({ author: Schema.Struct({ name: Schema.String }).annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }),
        }).annotate({ xmlNamespace: ATOM, xmlPrefix: 'atom' }),
        { rootName: 'feed' }
      );
      const value = { title: 'Example', entry: { author: { name: 'Ada' } } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual(
        `<atom:feed xmlns:atom="${ATOM}"><atom:title>Example</atom:title><atom:entry><auth:author xmlns:auth="${AUTH}"><auth:name>Ada</auth:name></auth:author></atom:entry></atom:feed>`
      );
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('encodes and decodes with name mapping', () =>
    Effect.gen(function* () {
      const codec = Schema.Struct({
        title: Schema.String,
        entry: Schema.Struct({
          author: Schema.Struct({ name: Schema.String.pipe(Schema.annotate({ xmlName: 'Name' })) }).annotate({
            xmlNamespace: AUTH,
            xmlPrefix: 'auth',
          }),
        }),
      }).pipe(Schema.annotate({ xmlNamespace: ATOM, xmlPrefix: 'atom', xmlName: 'feed' }), toCodecXml());
      const value = { title: 'Example', entry: { author: { name: 'Ada' } } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual(
        `<atom:feed xmlns:atom="${ATOM}"><atom:title>Example</atom:title><atom:entry><auth:author xmlns:auth="${AUTH}"><auth:Name>Ada</auth:Name></auth:author></atom:entry></atom:feed>`
      );
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('decodes a document whose prefix is not the one configured in the schema', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }).annotate({ xmlNamespace: ATOM, xmlPrefix: 'atom' }), { rootName: 'feed' });
      expect(yield* Schema.decodeEffect(codec)(`<x:feed xmlns:x="${ATOM}"><x:title>Example</x:title></x:feed>`)).toEqual({ title: 'Example' });
    })
  );

  it.effect('maps names to their fields when each element binds the same URI to a different prefix', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({
          title: Schema.String,
          entry: Schema.Struct({ author: Schema.Struct({ name: Schema.String }).annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }),
        }).annotate({ xmlNamespace: ATOM, xmlPrefix: 'atom' }),
        { rootName: 'feed' }
      );
      const document = `<q:feed xmlns:q="${ATOM}"><q:title>Example</q:title><q:entry><z:author xmlns:z="${AUTH}"><z:name>Ada</z:name></z:author></q:entry></q:feed>`;
      expect(yield* Schema.decodeEffect(codec)(document)).toEqual({ title: 'Example', entry: { author: { name: 'Ada' } } });
    })
  );

  it.effect('maps a differently-prefixed child when the URI is bound on the root alone', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }).annotate({ xmlNamespace: ATOM, xmlPrefix: 'atom' }), { rootName: 'feed' });
      // One prefix bound once, then used for both the root and its child, while the schema's own prefix is `atom`.
      expect(yield* Schema.decodeEffect(codec)(`<q:feed xmlns:q="${ATOM}"><q:title>Example</q:title></q:feed>`)).toEqual({ title: 'Example' });
    })
  );

  it.effect('maps a shared sub-schema whose URI arrives under a different prefix', () =>
    Effect.gen(function* () {
      const Shared = Schema.Struct({ c: Schema.String }).annotate({ xmlNamespace: 'urn:shared', xmlPrefix: 's' });
      const codec = toCodecXml(Schema.Struct({ b: Shared, d: Shared }), { rootName: 'a' });
      const document = `<a><q:b xmlns:q="urn:shared"><q:c>text</q:c></q:b><r:d xmlns:r="urn:shared"><r:c>other text</r:c></r:d></a>`;
      expect(yield* Schema.decodeEffect(codec)(document)).toEqual({ b: { c: 'text' }, d: { c: 'other text' } });
    })
  );

  it.effect('maps a differently-prefixed namespaced attribute', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ '@id': Schema.String.annotate({ xmlNamespace: 'urn:meta', xmlPrefix: 'meta' }), a: Schema.String }), {
        rootName: 'r',
      });
      expect(yield* Schema.decodeEffect(codec)(`<r xmlns:q="urn:meta" q:id="7"><a>x</a></r>`)).toEqual({ '@id': '7', a: 'x' });
    })
  );

  it.effect('maps a prefixed document to a schema whose namespace is the default', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ c: Schema.String }).annotate({ xmlNamespace: 'urn:shared' }), { rootName: 'b' });
      // The root itself is in the schema's default namespace and the child arrives under a prefix bound to the same URI.
      expect(yield* Schema.decodeEffect(codec)(`<b xmlns="urn:shared" xmlns:q="urn:shared"><q:c>text</q:c></b>`)).toEqual({ c: 'text' });
    })
  );

  it.effect('maps a default-namespaced document to a schema whose namespace is prefixed', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ c: Schema.String }).annotate({ xmlNamespace: 'urn:shared', xmlPrefix: 's' }), { rootName: 'b' });
      expect(yield* Schema.decodeEffect(codec)(`<b xmlns="urn:shared"><c>text</c></b>`)).toEqual({ c: 'text' });
    })
  );

  it.effect('refuses an element whose URI does not match the schema', () =>
    Effect.gen(function* () {
      // Strict by default: an element bound to a different URI than the annotated one is a different vocabulary, so decoding
      // fails instead of resolving the field by its local name alone.
      const codec = toCodecXml(
        Schema.Struct({ author: Schema.Struct({ name: Schema.String }).annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }),
        { rootName: 'feed' }
      );
      const result = yield* Schema.decodeEffect(codec)(`<feed><q:author xmlns:q="urn:other"><q:name>Ada</q:name></q:author></feed>`).pipe(
        Effect.result
      );
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/namespace/);
    })
  );

  it.effect('locates a nested namespace mismatch at its schema path', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ outer: Schema.Struct({ child: Schema.String.annotate({ xmlNamespace: 'urn:child', xmlPrefix: 'c' }) }) }),
        { rootName: 'r' }
      );
      const result = yield* Schema.decodeEffect(codec)('<r><outer><q:child xmlns:q="urn:other">v</q:child></outer></r>').pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/\["outer"\]\["child"\]/);
    })
  );

  it.effect('falls back to the local name when the URI does not match the schema and strict is off', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ author: Schema.Struct({ name: Schema.String }).annotate({ xmlNamespace: AUTH, xmlPrefix: 'auth' }) }),
        { rootName: 'feed', strict: false }
      );
      expect(yield* Schema.decodeEffect(codec)(`<feed><q:author xmlns:q="urn:other"><q:name>Ada</q:name></q:author></feed>`)).toEqual({
        author: { name: 'Ada' },
      });
    })
  );
});

describe('toCodecXml() - xmlName', () => {
  const ATOM = 'http://www.w3.org/2005/Atom';

  it.effect('writes an element name that differs from the schema field', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ mimeType: Schema.String.annotate({ xmlName: 'mime-type' }) }), { rootName: 'r' });
      expect(yield* Schema.encodeEffect(codec)({ mimeType: 'text/plain' })).toEqual('<r><mime-type>text/plain</mime-type></r>');
      expect(yield* Schema.decodeEffect(codec)('<r><mime-type>text/plain</mime-type></r>')).toEqual({ mimeType: 'text/plain' });
    })
  );

  it.effect('writes an attribute name that differs from the schema field', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ '@mimeType': Schema.String.annotate({ xmlName: 'mime-type' }) }), { rootName: 'r' });
      expect(yield* Schema.encodeEffect(codec)({ '@mimeType': 'text/plain' })).toEqual('<r mime-type="text/plain"/>');
      expect(yield* Schema.decodeEffect(codec)('<r mime-type="text/plain"/>')).toEqual({ '@mimeType': 'text/plain' });
    })
  );

  it.effect('names the root element from the annotation', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ a: Schema.String }).annotate({ xmlName: 'feed' }));
      expect(yield* Schema.encodeEffect(codec)({ a: 'x' })).toEqual('<feed><a>x</a></feed>');
    })
  );

  it.effect('combines xmlName with a namespace prefix', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ payload: Schema.String.annotate({ xmlNamespace: ATOM, xmlPrefix: 'atom', xmlName: 'Body' }) }).annotate({
          xmlNamespace: ATOM,
          xmlPrefix: 'atom',
        }),
        { rootName: 'feed' }
      );
      const value = { payload: 'x' };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual(`<atom:feed xmlns:atom="${ATOM}"><atom:Body>x</atom:Body></atom:feed>`);
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('combines xmlName with a namespaced attribute', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ '@format': Schema.String.annotate({ xmlName: 'mime-type', xmlNamespace: 'urn:meta', xmlPrefix: 'meta' }) }),
        { rootName: 'note' }
      );
      expect(yield* Schema.encodeEffect(codec)({ '@format': 'text/plain' })).toEqual('<note xmlns:meta="urn:meta" meta:mime-type="text/plain"/>');
      expect(yield* Schema.decodeEffect(codec)('<note xmlns:meta="urn:meta" meta:mime-type="text/plain"/>')).toEqual({ '@format': 'text/plain' });
    })
  );

  it.effect('renames nested elements inside a namespace', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ order: Schema.Struct({ total: Schema.String.annotate({ xmlName: 'Total' }) }).annotate({ xmlName: 'Order' }) }).annotate({
          xmlNamespace: 'urn:shop',
        }),
        { rootName: 'shop' }
      );
      const value = { order: { total: '10' } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<shop xmlns="urn:shop"><Order><Total>10</Total></Order></shop>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('refuses an xmlName that carries a prefix', () =>
    Effect.sync(() => {
      expect(() => toCodecXml(Schema.Struct({ a: Schema.String.annotate({ xmlName: 'soap:a' }) }))).toThrow(/must be a local name/);
    })
  );

  it.effect('sets an element xmlName through annotateKey', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ mimeType: Schema.String.pipe(Schema.annotateKey({ xmlName: 'mime-type' })) }), { rootName: 'r' });
      const text = yield* Schema.encodeEffect(codec)({ mimeType: 'text/plain' });
      expect(text).toEqual('<r><mime-type>text/plain</mime-type></r>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual({ mimeType: 'text/plain' });
    })
  );

  it.effect('sets an attribute xmlName through annotateKey', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ '@mimeType': Schema.String.pipe(Schema.annotateKey({ xmlName: 'mime-type' })) }), { rootName: 'r' });
      const text = yield* Schema.encodeEffect(codec)({ '@mimeType': 'text/plain' });
      expect(text).toEqual('<r mime-type="text/plain"/>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual({ '@mimeType': 'text/plain' });
    })
  );

  it.effect('round-trips a renamed attribute and a renamed root', () =>
    Effect.gen(function* () {
      const attribute = toCodecXml(Schema.Struct({ '@mimeType': Schema.String.annotate({ xmlName: 'mime-type' }) }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(attribute)('<r mime-type="text/plain"/>')).toEqual({ '@mimeType': 'text/plain' });

      const root = toCodecXml(Schema.Struct({ a: Schema.String }).annotate({ xmlName: 'feed' }));
      expect(yield* Schema.decodeEffect(root)('<feed><a>x</a></feed>')).toEqual({ a: 'x' });
    })
  );

  it.effect('wraps a renamed array element as a one-member array on decode', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ items: Schema.Array(Schema.Struct({ v: Schema.String })).pipe(Schema.annotate({ xmlName: 'item' })) }),
        { rootName: 'r' }
      );
      // The wire name is `item`, so a single occurrence is read as the one-member array the schema describes.
      expect(yield* Schema.encodeEffect(codec)({ items: [{ v: 'a' }] })).toEqual('<r><item><v>a</v></item></r>');
      expect(yield* Schema.decodeEffect(codec)('<r><item><v>a</v></item></r>')).toEqual({ items: [{ v: 'a' }] });
      expect(yield* Schema.decodeEffect(codec)('<r><item><v>a</v></item><item><v>b</v></item></r>')).toEqual({ items: [{ v: 'a' }, { v: 'b' }] });
    })
  );

  it.effect('maps a renamed element whose namespace arrives under a different prefix', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ payload: Schema.String.annotate({ xmlNamespace: ATOM, xmlPrefix: 'atom', xmlName: 'Body' }) }).annotate({
          xmlNamespace: ATOM,
          xmlPrefix: 'atom',
        }),
        { rootName: 'feed' }
      );
      // The wire local name `Body` is what resolves, and it is resolved by the URI even though the prefix differs.
      expect(yield* Schema.decodeEffect(codec)(`<q:feed xmlns:q="${ATOM}"><q:Body>x</q:Body></q:feed>`)).toEqual({ payload: 'x' });
    })
  );

  describe('with a namespace prefix mismatch', () => {
    const META = 'urn:meta';

    it.effect('maps a renamed field and its renamed namespaced attribute under different prefixes', () =>
      Effect.gen(function* () {
        const codec = toCodecXml(
          Schema.Struct({
            node: Schema.Struct({
              '@id': Schema.String.annotate({ xmlNamespace: META, xmlPrefix: 'meta', xmlName: 'ID' }),
              c: Schema.String.annotate({ xmlName: 'value' }),
            }).annotate({ xmlNamespace: 'urn:shared', xmlPrefix: 's', xmlName: 'node' }),
          }),
          { rootName: 'a' }
        );
        const value = { node: { '@id': '1', c: 'text' } };
        expect(yield* Schema.encodeEffect(codec)(value)).toEqual(
          `<a><s:node xmlns:s="urn:shared" xmlns:meta="${META}" meta:ID="1"><s:value>text</s:value></s:node></a>`
        );
        // Both the renamed element (`b` vs `s`) and the renamed attribute (`m` vs `meta`) arrive under a different prefix.
        expect(
          yield* Schema.decodeEffect(codec)(`<a><b:node xmlns:b="urn:shared" xmlns:m="${META}" m:ID="1"><b:value>text</b:value></b:node></a>`)
        ).toEqual(value);
      })
    );

    it.effect('maps a shared renamed sub-schema when each node binds the URI to a different prefix', () =>
      Effect.gen(function* () {
        const Shared = Schema.Struct({
          '@id': Schema.String.annotate({ xmlNamespace: META, xmlPrefix: 'meta', xmlName: 'ID' }),
          c: Schema.String.annotate({ xmlName: 'value' }),
        }).annotate({ xmlNamespace: 'urn:shared', xmlPrefix: 's' });
        // The two nodes carry distinct wire names, because two siblings cannot share one local name under the same element.
        const codec = toCodecXml(Schema.Struct({ b: Shared.annotate({ xmlName: 'nodeB' }), d: Shared.annotate({ xmlName: 'nodeD' }) }), {
          rootName: 'a',
        });
        const value = { b: { '@id': '1', c: 'text' }, d: { '@id': '2', c: 'other text' } };
        expect(yield* Schema.encodeEffect(codec)(value)).toEqual(
          `<a><s:nodeB xmlns:s="urn:shared" xmlns:meta="${META}" meta:ID="1"><s:value>text</s:value></s:nodeB>` +
            `<s:nodeD xmlns:s="urn:shared" xmlns:meta="${META}" meta:ID="2"><s:value>other text</s:value></s:nodeD></a>`
        );
        // `b` binds `urn:shared` to `q` and `urn:meta` to `m`; `d` binds them to `r` and `n`. Each renamed name resolves by URI.
        expect(
          yield* Schema.decodeEffect(codec)(
            `<a><q:nodeB xmlns:q="urn:shared" xmlns:m="${META}" m:ID="1"><q:value>text</q:value></q:nodeB>` +
              `<r:nodeD xmlns:r="urn:shared" xmlns:n="${META}" n:ID="2"><r:value>other text</r:value></r:nodeD></a>`
          )
        ).toEqual(value);
      })
    );

    it.effect('maps a renamed element when the schema binds the default namespace and the document a prefix', () =>
      Effect.gen(function* () {
        const codec = toCodecXml(
          Schema.Struct({ payload: Schema.String.annotate({ xmlNamespace: ATOM, xmlName: 'Body' }) }).annotate({ xmlNamespace: ATOM }),
          { rootName: 'feed' }
        );
        expect(yield* Schema.encodeEffect(codec)({ payload: 'x' })).toEqual(`<feed xmlns="${ATOM}"><Body>x</Body></feed>`);
        // The schema has no prefix (a default namespace); the document renames the element and binds the URI to `q`, with the root in the
        // default namespace as the schema writes it.
        expect(yield* Schema.decodeEffect(codec)(`<feed xmlns="${ATOM}" xmlns:q="${ATOM}"><q:Body>x</q:Body></feed>`)).toEqual({ payload: 'x' });
      })
    );

    it.effect('refuses two siblings renamed to the same xmlName', () =>
      Effect.sync(() => {
        // A local name resolves to one field under one element, so two siblings cannot share a wire name.
        const Shared = Schema.Struct({ c: Schema.String }).annotate({ xmlName: 'node' });
        expect(() => toCodecXml(Schema.Struct({ b: Shared, d: Shared }))).toThrow(/both resolve to "node" under the same element/);
      })
    );
  });
});

describe('toCodecXml() - xmlAttribute', () => {
  it.effect('marks a field as an attribute without the @ prefix', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ version: Schema.String.annotate({ xmlAttribute: true }) }), { rootName: 'r' });
      expect(yield* Schema.encodeEffect(codec)({ version: '1' })).toEqual('<r version="1"/>');
      expect(yield* Schema.decodeEffect(codec)('<r version="1"/>')).toEqual({ version: '1' });
    })
  );

  it.effect('combines xmlAttribute with xmlName', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ format: Schema.String.annotate({ xmlAttribute: true, xmlName: 'mime-type' }) }), { rootName: 'r' });
      expect(yield* Schema.encodeEffect(codec)({ format: 'text/plain' })).toEqual('<r mime-type="text/plain"/>');
      expect(yield* Schema.decodeEffect(codec)('<r mime-type="text/plain"/>')).toEqual({ format: 'text/plain' });
    })
  );

  it.effect('writes a namespaced attribute marked with xmlAttribute', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ version: Schema.String.annotate({ xmlAttribute: true, xmlNamespace: 'urn:meta', xmlPrefix: 'meta' }) }),
        { rootName: 'note' }
      );
      const value = { version: '1' };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<note xmlns:meta="urn:meta" meta:version="1"/>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('keeps an element and an attribute of the same local name apart', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({
          '@id': Schema.String.annotate({ xmlNamespace: 'urn:meta', xmlPrefix: 'meta' }),
          id: Schema.String.annotate({ xmlNamespace: 'urn:meta', xmlPrefix: 'meta' }),
        }),
        { rootName: 'r' }
      );
      const value = { '@id': 'a', id: 'e' };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<r xmlns:meta="urn:meta" meta:id="a"><meta:id>e</meta:id></r>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('marks an attribute through annotateKey', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ version: Schema.String.pipe(Schema.annotateKey({ xmlAttribute: true })) }), { rootName: 'r' });
      expect(yield* Schema.encodeEffect(codec)({ version: '1' })).toEqual('<r version="1"/>');
      expect(yield* Schema.decodeEffect(codec)('<r version="1"/>')).toEqual({ version: '1' });
    })
  );

  it.effect('refuses a namespaced attribute marked with xmlAttribute but no prefix', () =>
    Effect.sync(() => {
      expect(() => toCodecXml(Schema.Struct({ version: Schema.String.annotate({ xmlAttribute: true, xmlNamespace: 'urn:meta' }) }))).toThrow(
        /needs xmlPrefix/
      );
    })
  );
});

describe('toCodecXml() - elements with only attributes', () => {
  it.effect('writes a nested element with one attribute as self-closing and reads it back', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ item: Schema.Struct({ '@id': Schema.String }) }), { rootName: 'r' });
      const value = { item: { '@id': '1' } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<r><item id="1"/></r>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('writes a nested element with several attributes as self-closing and reads it back', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ item: Schema.Struct({ '@id': Schema.String, '@type': Schema.String, '@ref': Schema.String }) }), {
        rootName: 'r',
      });
      const value = { item: { '@id': '1', '@type': 'x', '@ref': 'y' } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<r><item id="1" type="x" ref="y"/></r>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('writes a root element with only attributes as self-closing and reads it back', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ '@id': Schema.String, '@type': Schema.String }), { rootName: 'r' });
      const value = { '@id': '1', '@type': 'x' };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<r id="1" type="x"/>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('writes an attribute-only element marked with xmlAttribute and reads it back', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ item: Schema.Struct({ id: Schema.String.annotate({ xmlAttribute: true }) }) }), { rootName: 'r' });
      const value = { item: { id: '1' } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<r><item id="1"/></r>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('writes a namespaced attribute-only element and reads it back', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ item: Schema.Struct({ '@id': Schema.String }).annotate({ xmlNamespace: 'urn:items', xmlPrefix: 'i' }) }),
        { rootName: 'r' }
      );
      const value = { item: { '@id': '1' } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<r><i:item xmlns:i="urn:items" id="1"/></r>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('writes a repeated attribute-only element and reads it back', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ item: Schema.Array(Schema.Struct({ '@id': Schema.String })) }), { rootName: 'r' });
      const value = { item: [{ '@id': '1' }, { '@id': '2' }] };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<r><item id="1"/><item id="2"/></r>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );
});

describe('toCodecXml() - xmlValue', () => {
  it.effect('writes a field marked xmlValue as the element character data', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ '@currency': Schema.String, amount: Schema.String.annotate({ xmlValue: true }) }), {
        rootName: 'price',
      });
      const value = { '@currency': 'USD', amount: '19.99' };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<price currency="USD">19.99</price>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('writes xmlValue alongside child elements', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ content: Schema.String.annotate({ xmlValue: true }), em: Schema.String }), { rootName: 'p' });
      const value = { content: 'hi', em: '' };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<p>hi<em/></p>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('writes xmlValue inside a namespaced element', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({ '@id': Schema.String, amount: Schema.String.annotate({ xmlValue: true }) }).annotate({
          xmlNamespace: 'urn:price',
          xmlPrefix: 'p',
        }),
        { rootName: 'price' }
      );
      const value = { '@id': '1', amount: '19.99' };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<p:price xmlns:p="urn:price" id="1">19.99</p:price>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('marks the value through annotateKey', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ '@id': Schema.String, amount: Schema.String.pipe(Schema.annotateKey({ xmlValue: true })) }), {
        rootName: 'price',
      });
      const value = { '@id': '1', amount: '19.99' };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<price id="1">19.99</price>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('refuses a field marked as both an attribute and the value', () =>
    Effect.sync(() => {
      expect(() => toCodecXml(Schema.Struct({ a: Schema.String.annotate({ xmlValue: true, xmlAttribute: true }) }))).toThrow(
        /both an attribute and the element's value/
      );
    })
  );

  it.effect('refuses a value field with an xmlName', () =>
    Effect.sync(() => {
      expect(() => toCodecXml(Schema.Struct({ a: Schema.String.annotate({ xmlValue: true, xmlName: 'x' }) }))).toThrow(/cannot have an xmlName/);
    })
  );

  it.effect('writes a value field for each of two sibling elements', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({
          first: Schema.Struct({ '@id': Schema.String, title: Schema.String.annotate({ xmlValue: true }) }),
          second: Schema.Struct({ '@id': Schema.String, body: Schema.String.annotate({ xmlValue: true }) }),
        }),
        { rootName: 'root' }
      );
      const value = { first: { '@id': '1', title: 'a' }, second: { '@id': '2', body: 'b' } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<root><first id="1">a</first><second id="2">b</second></root>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('writes the same value field for two sibling elements', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({
          first: Schema.Struct({ '@id': Schema.String, text: Schema.String.annotate({ xmlValue: true }) }),
          second: Schema.Struct({ '@id': Schema.String, text: Schema.String.annotate({ xmlValue: true }) }),
        }),
        { rootName: 'root' }
      );
      const value = { first: { '@id': '1', text: 'a' }, second: { '@id': '2', text: 'b' } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<root><first id="1">a</first><second id="2">b</second></root>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('writes a value field for the same name nested differently', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({
          items: Schema.Array(Schema.Struct({ '@id': Schema.String, title: Schema.String.annotate({ xmlValue: true }) })).pipe(
            Schema.annotate({ xmlName: 'item' })
          ),
          group: Schema.Struct({
            item: Schema.Struct({ '@id': Schema.String, note: Schema.String.annotate({ xmlValue: true }) }).pipe(
              Schema.annotate({ xmlName: 'item' })
            ),
          }),
        }),
        { rootName: 'root' }
      );
      const value = { items: [{ '@id': '1', title: 'a' }], group: { item: { '@id': '2', note: 'b' } } };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<root><item id="1">a</item><group><item id="2">b</item></group></root>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('refuses two value fields on the same element', () =>
    Effect.sync(() => {
      expect(() =>
        toCodecXml(Schema.Struct({ a: Schema.String.annotate({ xmlValue: true }), b: Schema.String.annotate({ xmlValue: true }) }))
      ).toThrow(/more than one value field/);
    })
  );
});

describe('toCodecXml() - plain values with attributes', () => {
  it.effect('reads a plain string from an element that also carries attributes, discarding them', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }), { rootName: 'book' });
      expect(yield* Schema.decodeEffect(codec)('<book><title lang="en">Dune</title></book>')).toEqual({ title: 'Dune' });
    })
  );

  it.effect('reads a plain number from an element that also carries attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ weight: Schema.Finite }), { rootName: 'item' });
      expect(yield* Schema.decodeEffect(codec)('<item><weight unit="kg">1.5</weight></item>')).toEqual({ weight: 1.5 });
    })
  );

  it.effect('reads every member of a repeated plain field that carries attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ tag: Schema.Array(Schema.String) }), { rootName: 'book' });
      expect(yield* Schema.decodeEffect(codec)('<book><tag id="1">a</tag><tag id="2">b</tag></book>')).toEqual({ tag: ['a', 'b'] });
    })
  );

  it.effect('reads a plain value through a nullable field that carries attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.NullOr(Schema.String) }), { rootName: 'book' });
      expect(yield* Schema.decodeEffect(codec)('<book><title lang="en">Dune</title></book>')).toEqual({ title: 'Dune' });
    })
  );

  it.effect('keeps the attributes a struct schema declares', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ '@href': Schema.String, '#text': Schema.String }), { rootName: 'a' });
      expect(yield* Schema.decodeEffect(codec)('<a href="/a">link</a>')).toEqual({ '@href': '/a', '#text': 'link' });
    })
  );

  it.effect('fails when a plain value element also carries a child element', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }), { rootName: 'book' });
      const result = yield* Schema.decodeEffect(codec)('<book><title lang="en">Dune<subtitle>Messiah</subtitle></title></book>').pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect('fails when a plain value element carries only children', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String }), { rootName: 'book' });
      const result = yield* Schema.decodeEffect(codec)('<book><title><subtitle>Messiah</subtitle></title></book>').pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});

describe('toCodecXml() - plain values with attributes and annotations', () => {
  const ATOM = 'http://www.w3.org/2005/Atom';

  it.effect('reads a plain value renamed with xmlName while dropping its attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String.annotate({ xmlName: 'Title' }) }), { rootName: 'book' });
      expect(yield* Schema.decodeEffect(codec)('<book><Title lang="en">Dune</Title></book>')).toEqual({ title: 'Dune' });
    })
  );

  it.effect('reads a namespaced plain value while dropping its element attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String.annotate({ xmlNamespace: ATOM, xmlPrefix: 'atom' }) }), { rootName: 'feed' });
      expect(yield* Schema.decodeEffect(codec)(`<feed xmlns:atom="${ATOM}"><atom:title lang="en">Dune</atom:title></feed>`)).toEqual({
        title: 'Dune',
      });
    })
  );

  it.effect('reads a namespaced plain value set through annotateKey while dropping its attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String.pipe(Schema.annotateKey({ xmlNamespace: ATOM, xmlPrefix: 'atom' })) }), {
        rootName: 'feed',
      });
      expect(yield* Schema.decodeEffect(codec)(`<feed xmlns:atom="${ATOM}"><atom:title lang="en">Dune</atom:title></feed>`)).toEqual({
        title: 'Dune',
      });
    })
  );

  it.effect('keeps an attribute marked with xmlAttribute beside a plain value that drops its own', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ id: Schema.String.annotate({ xmlAttribute: true }), title: Schema.String }), { rootName: 'book' });
      expect(yield* Schema.decodeEffect(codec)('<book id="1"><title lang="en">Dune</title></book>')).toEqual({ id: '1', title: 'Dune' });
    })
  );

  it.effect('fails when a plain value renamed with xmlName also carries a child element', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ title: Schema.String.annotate({ xmlName: 'Title' }) }), { rootName: 'book' });
      const result = yield* Schema.decodeEffect(codec)('<book><Title lang="en">Dune<subtitle>Messiah</subtitle></Title></book>').pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});

describe('toCodecXml() - plain values with attributes and literals', () => {
  it.effect('reads a literal from an element that also carries attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ status: Schema.Literal('ok') }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><status code="200">ok</status></r>')).toEqual({ status: 'ok' });
    })
  );

  it.effect('reads Schema.Literals from an element that also carries attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ status: Schema.Literals(['ok', 'warn', 'error']) }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><status code="200">ok</status></r>')).toEqual({ status: 'ok' });
    })
  );

  it.effect('reads numeric literals from an element that also carries attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ code: Schema.Literals([200, 404, 500]) }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><code scope="http">404</code></r>')).toEqual({ code: 404 });
    })
  );

  it.effect('reads boolean literals from an element that also carries attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ active: Schema.Literals([true, false]) }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><active kind="flag">false</active></r>')).toEqual({ active: false });
    })
  );

  it.effect('reads a mixed-kind literal union from an element that also carries attributes', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ flag: Schema.Literals(['on', 'off', true, false]) }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><flag kind="switch">true</flag></r>')).toEqual({ flag: true });
    })
  );

  it.effect('fails when a Schema.Literals element also carries a child element', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ status: Schema.Literals(['ok', 'warn']) }), { rootName: 'r' });
      const result = yield* Schema.decodeEffect(codec)('<r><status code="200">ok<why>x</why></status></r>').pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});

describe('toCodecXml() - plain values read through structures', () => {
  it.effect('reads a struct with a value field from an element reduced to bare character data', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({
          price: Schema.Struct({
            amount: Schema.Finite.annotate({ xmlValue: true }),
            currency: Schema.String.pipe(Schema.annotate({ xmlAttribute: true, xmlName: 'currency' }), Schema.optional),
          }),
        }),
        { rootName: 'r' }
      );
      expect(yield* Schema.decodeEffect(codec)('<r><price>1.5</price></r>')).toEqual({ price: { amount: 1.5 } });
    })
  );

  it.effect('reads a plain value from a field inside a union member', () =>
    Effect.gen(function* () {
      const allowance = Schema.Struct({ kind: Schema.Literal('allowance'), id: Schema.Literals(['x', 'y']) });
      const charge = Schema.Struct({ kind: Schema.Literal('charge'), id: Schema.Literals(['x', 'y']) });
      const codec = toCodecXml(Schema.Struct({ item: Schema.Union([allowance, charge], { mode: 'oneOf' }) }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><item><kind>allowance</kind><id schemeID="c">x</id></item></r>')).toEqual({
        item: { kind: 'allowance', id: 'x' },
      });
    })
  );

  it.effect('reads a plain value from each member of an optional repeated field', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ tag: Schema.Array(Schema.Literals(['x', 'y'])).pipe(Schema.optional) }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><tag schemeID="c">x</tag><tag schemeID="c">y</tag></r>')).toEqual({ tag: ['x', 'y'] });
    })
  );
});

describe('toCodecXml() - empty elements under an array field', () => {
  const Items = Schema.Struct({ item: Schema.Array(Schema.Struct({ v: Schema.optional(Schema.String) })) });

  it.effect('reads an empty element under an array of structs as one empty object', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Items, { rootName: 'r' });
      // An empty array renders as a single empty element, and reads back as one empty object.
      expect(yield* Schema.encodeEffect(codec)({ item: [] })).toEqual('<r><item/></r>');
      expect(yield* Schema.decodeEffect(codec)('<r><item/></r>')).toEqual({ item: [{}] });
      expect(yield* Schema.encodeEffect(codec)({ item: [{}] })).toEqual('<r><item/></r>');
    })
  );

  it.effect('reads a repeated empty element as one empty object per element', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Items, { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><item/><item/></r>')).toEqual({ item: [{}, {}] });
    })
  );

  it.effect('keeps the members of a repeated structural element that carry content', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ item: Schema.Array(Schema.Struct({ v: Schema.String })) }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><item><v>1</v></item><item><v>2</v></item></r>')).toEqual({ item: [{ v: '1' }, { v: '2' }] });
    })
  );

  it.effect('reads a namespaced empty element as one empty object', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(
        Schema.Struct({
          item: Schema.Array(Schema.Struct({ v: Schema.optional(Schema.String) })).annotate({ xmlNamespace: 'urn:items', xmlPrefix: 'i' }),
        }),
        { rootName: 'r' }
      );
      // The element carries only its namespace declaration, which the codec drops, leaving an empty record.
      expect(yield* Schema.decodeEffect(codec)('<r><i:item xmlns:i="urn:items"/></r>')).toEqual({ item: [{}] });
    })
  );

  it.effect('reads an empty element under an array of plain values as an empty array', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ tag: Schema.Array(Schema.String) }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><tag/></r>')).toEqual({ tag: [] });
      // A plain-value member is not structural, so a run of empty elements stays a run of empty strings.
      expect(yield* Schema.decodeEffect(codec)('<r><tag/><tag/></r>')).toEqual({ tag: ['', ''] });
    })
  );

  it.effect('keeps the members of an array of plain values that carry content', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ tag: Schema.Array(Schema.String) }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><tag>a</tag><tag>b</tag></r>')).toEqual({ tag: ['a', 'b'] });
    })
  );

  it.effect('reads an empty root document as an empty array', () =>
    Effect.gen(function* () {
      const codec = Schema.Array(Schema.String).pipe(toCodecXml({ rootName: 'r' }));
      expect(yield* Schema.encodeEffect(codec)([])).toEqual('<r></r>');
      expect(yield* Schema.decodeEffect(codec)('<r></r>')).toEqual([]);
    })
  );
});

describe('toCodecXml() - failures', () => {
  it.effect('reports a malformed document as a schema failure with the parse message', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ a: Schema.String }), { rootName: 'r' });
      const result = yield* Schema.decodeEffect(codec)('<r><a>x</r>').pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/Closing tag/);
    })
  );

  it.effect('reports a schema mismatch as a failure, not as a render or parse error', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ a: Schema.Finite }), { rootName: 'r' });
      const result = yield* Schema.decodeEffect(codec)('<r><a>not a number</a></r>').pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect('refuses a name it cannot spell when the render is in error mode', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ 'not a name': Schema.String }), { rootName: 'r', name: 'error' });
      const result = yield* Schema.encodeEffect(codec)({ 'not a name': 'x' }).pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/Invalid XML name/);
    })
  );

  it.effect('repairs a name it cannot spell by default', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ 'not a name': Schema.String }), { rootName: 'r' });
      expect(yield* Schema.encodeEffect(codec)({ 'not a name': 'x' })).toEqual('<r><not_a_name>x</not_a_name></r>');
    })
  );

  it.effect('logs nothing containing the document when a decode fails', () =>
    Effect.gen(function* () {
      const secret = 'document-secret-text-that-must-not-be-logged';
      const codec = toCodecXml(Schema.Struct({ a: Schema.String }), { rootName: 'r' });
      const entries: Array<string> = [];
      const capture = Logger.layer([Logger.make(({ message }: { message: unknown }) => entries.push(globalThis.String(message)))]);
      const result = yield* Schema.decodeEffect(codec)(`<r><a>${secret}</b></r>`).pipe(Effect.exit, Effect.provide(capture));
      assert(Exit.isFailure(result));
      expect(entries).toEqual([]);
    })
  );
});

layer(Layer.empty)('toCodecXml() - fields named after Object.prototype members', it => {
  it.effect('round-trips a field named constructor', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ constructor: Schema.String }), { rootName: 'r' });
      const text = yield* Schema.encodeEffect(codec)({ constructor: 'x' });
      expect(text).toEqual('<r><constructor>x</constructor></r>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual({ constructor: 'x' });
    })
  );

  it.effect('reads a constructor field whose element carries attributes as a plain value', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ constructor: Schema.String }), { rootName: 'r' });
      expect(yield* Schema.decodeEffect(codec)('<r><constructor lang="en">x</constructor></r>')).toEqual({ constructor: 'x' });
    })
  );

  it.effect('round-trips a namespaced field named constructor', () =>
    Effect.gen(function* () {
      const codec = toCodecXml(Schema.Struct({ constructor: Schema.String.annotate({ xmlNamespace: 'urn:shared' }) }), { rootName: 'r' });
      const value = { constructor: 'x' };
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<r><constructor xmlns="urn:shared">x</constructor></r>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('round-trips a namespaced field named __proto__', () =>
    Effect.gen(function* () {
      const fields: globalThis.Record<string, Schema.Codec<string>> = Object.create(null);
      fields['__proto__'] = Schema.String.annotate({ xmlNamespace: 'urn:shared' });
      const codec = toCodecXml(Schema.Struct(fields), { rootName: 'r' });
      const value: globalThis.Record<string, string> = Object.create(null);
      value['__proto__'] = 'x';
      const text = yield* Schema.encodeEffect(codec)(value);
      expect(text).toEqual('<r><__proto__ xmlns="urn:shared">x</__proto__></r>');
      expect(yield* Schema.decodeEffect(codec)(text)).toEqual(value);
    })
  );

  it.effect('normalizes a plain field named __proto__ onto an own key', () =>
    Effect.gen(function* () {
      const fields: globalThis.Record<string, Schema.Codec<string>> = Object.create(null);
      fields['__proto__'] = Schema.String;
      const ast = Schema.toCodecStringTree(Schema.Struct(fields)).ast;
      const inner: globalThis.Record<string, XmlValue> = Object.create(null);
      inner['@id'] = '1';
      inner['#text'] = 'x';
      const record: globalThis.Record<string, XmlValue> = Object.create(null);
      record['__proto__'] = inner;
      const result = normalizePlainValue(record, ast, '');
      assert(Result.isSuccess(result));
      const normalized = result.success as globalThis.Record<string, XmlValue | undefined>;
      expect(Record.has(normalized, '__proto__')).toBe(true);
      expect(normalized['__proto__']).toBe('x');
      expect(Object.getPrototypeOf(normalized)).toBeNull();
    })
  );
});
