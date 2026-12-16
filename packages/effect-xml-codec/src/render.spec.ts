/**
 * @description Specs for the renderer: how a value becomes XML text. Everything here is about output, and the round-trip specs in
 * `round-trip.spec.ts` are about output that can be read back.
 */

import { assert, describe, expect, it, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';

import type { XmlValue } from '#/xml-value.ts';

import { escapeAttribute, escapeText, renderXml } from '#/render.ts';

layer(Layer.empty)('renderXml(): elements', it => {
  it.effect('writes a record as an element named by its key', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ title: 'Dune' }, { rootName: 'book' })).toBe('<book><title>Dune</title></book>');
    })
  );

  it.effect('nests records as child elements', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ author: { first: 'Frank' } }, { rootName: 'book' })).toBe('<book><author><first>Frank</first></author></book>');
    })
  );

  it.effect('writes character data on its own', () =>
    Effect.gen(function* () {
      expect(yield* renderXml('hello', { rootName: 'book' })).toBe('<book>hello</book>');
    })
  );

  it.effect('writes an element with no content as self-closing by default', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: '' }, { rootName: 'r' })).toBe('<r><a/></r>');
    })
  );

  it.effect('writes an element with no content as a pair of tags when asked', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: '' }, { rootName: 'r', suppressEmptyNode: false })).toBe('<r><a></a></r>');
    })
  );

  it.effect('writes an element with only attributes as self-closing', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '@id': '1' }, { rootName: 'r' })).toBe('<r id="1"/>');
    })
  );

  it.effect('writes a record with nothing in it as self-closing', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({}, { rootName: 'r' })).toBe('<r/>');
    })
  );

  it.effect('defaults the root name to root', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: '1' })).toBe('<root><a>1</a></root>');
    })
  );

  it.effect('repairs an illegal element name rather than emitting a broken document', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ 'not a name': 'x' }, { rootName: 'r' })).toBe('<r><not_a_name>x</not_a_name></r>');
    })
  );

  it.effect('refuses an illegal element name in error mode', () =>
    Effect.gen(function* () {
      const result = yield* renderXml({ 'not a name': 'x' }, { rootName: 'r', name: 'error' }).pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/Invalid XML name/);
    })
  );

  it.effect('stops at the configured depth instead of exhausting the stack', () =>
    Effect.gen(function* () {
      // Built rather than written out, because a document deep enough to matter is absurd to spell out.
      let deep: XmlValue = { end: 'x' };
      for (let i = 0; i < 50; i++) deep = { nest: deep };

      const result = yield* renderXml(deep, { rootName: 'r', maxDepth: 10 }).pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/maxDepth/);
    })
  );

  it.effect('writes a document nested exactly to the limit', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: { b: { c: 'x' } } }, { rootName: 'r', maxDepth: 3 })).toBe('<r><a><b><c>x</c></b></a></r>');
    })
  );
});

layer(Layer.empty)('renderXml(): attributes', it => {
  it.effect('writes an @-prefixed key as an attribute', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '@id': '1', title: 'Dune' }, { rootName: 'book' })).toBe('<book id="1"><title>Dune</title></book>');
    })
  );

  it.effect('writes a namespace declaration, which is what @xmlns is for', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '@xmlns': 'urn:books' }, { rootName: 'book' })).toBe('<book xmlns="urn:books"/>');
    })
  );

  it.effect('writes every attribute before any child', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ title: 'Dune', '@a': '1', '@b': '2' }, { rootName: 'r' })).toBe('<r a="1" b="2"><title>Dune</title></r>');
    })
  );

  it.effect('omits an attribute with no value rather than writing an empty one', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '@a': undefined, '@b': '1' }, { rootName: 'r' })).toBe('<r b="1"/>');
    })
  );

  it.effect('omits a child with no value rather than writing an empty one', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: undefined, b: '1' }, { rootName: 'r' })).toBe('<r><b>1</b></r>');
    })
  );

  it.effect('repairs an illegal attribute name', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '@not a name': '1' }, { rootName: 'r' })).toBe('<r not_a_name="1"/>');
    })
  );

  it.effect('refuses an illegal attribute name in error mode', () =>
    Effect.gen(function* () {
      const result = yield* renderXml({ '@not a name': '1' }, { rootName: 'r', name: 'error' }).pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/Invalid XML name/);
    })
  );

  it.effect('escapes a value so it cannot break out of its attribute', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '@a': '" onload="alert(1)' }, { rootName: 'r' })).toBe('<r a="&quot; onload=&quot;alert(1)"/>');
    })
  );

  it.effect('escapes the XML-unsafe characters in an attribute value', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '@a': `<&>"'` }, { rootName: 'r' })).toBe('<r a="&lt;&amp;&gt;&quot;&apos;"/>');
    })
  );

  it.effect('writes a newline in an attribute as a character reference, so it survives a read', () =>
    Effect.gen(function* () {
      // XML normalizes a literal newline in an attribute value to a space. The
      // character reference is the only spelling that comes back as a newline.
      expect(yield* renderXml({ '@a': 'x\ny' }, { rootName: 'r' })).toBe('<r a="x&#10;y"/>');
    })
  );

  it.effect('writes a tab and a carriage return in an attribute as character references', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '@a': 'x\ty\r' }, { rootName: 'r' })).toBe('<r a="x&#9;y&#13;"/>');
    })
  );
});

describe('renderXml(): character data', () => {
  it.effect('reads the reserved text key as the element content', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '@id': '1', '#text': 'hello' }, { rootName: 'a' })).toBe('<a id="1">hello</a>');
    })
  );

  it.effect('writes text before children', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '#text': 'hi', b: 'x' }, { rootName: 'a' })).toBe('<a>hi<b>x</b></a>');
    })
  );

  it.effect('escapes the XML-unsafe characters in text', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: `<&>"'` }, { rootName: 'r' })).toBe('<r><a>&lt;&amp;&gt;&quot;&apos;</a></r>');
    })
  );

  it.effect('leaves a non-ASCII character alone, because XML carries it natively', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: 'café' }, { rootName: 'r' })).toBe('<r><a>café</a></r>');
    })
  );

  it.effect('never writes an HTML named entity, which no XML parser would resolve', () =>
    Effect.gen(function* () {
      // `&eacute;` is well-formed XML but only valid against a DTD that declares
      // it. The five predefined names are the only ones every parser knows.
      const out = yield* renderXml({ a: 'café' }, { rootName: 'r' });
      expect(out).not.toContain('&eacute;');
    })
  );

  it.effect('refuses text holding a character XML 1.0 forbids', () =>
    Effect.gen(function* () {
      const ref = yield* renderXml({ a: 'x\u0001y' }, { rootName: 'r' }).pipe(Effect.result);
      assert(Result.isFailure(ref));
      expect(ref.failure.message).toMatch(/cannot appear in XML 1\.0/);
      expect(() => escapeText('x\u0001y')).toThrow(/cannot appear in XML 1\.0/);
      expect(() => escapeText('x\uFFFEy')).toThrow(/cannot appear in XML 1\.0/);
      expect(() => escapeText('x\uD800y')).toThrow(/cannot appear in XML 1\.0/);
    })
  );

  it.effect('writes a character XML 1.1 only permits as a reference, as a reference, under 1.1', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: 'x\u0001y' }, { rootName: 'r', xmlVersion: '1.1' })).toBe('<r><a>x&#1;y</a></r>');
      const ref = yield* renderXml({ a: 'x\uFFFEy' }, { rootName: 'r', xmlVersion: '1.1' }).pipe(Effect.result);
      assert(Result.isFailure(ref));
      expect(ref.failure.message).toMatch(/cannot appear in XML 1\.1/);
    })
  );

  it.effect('writes NEL and LINE SEPARATOR as references under XML 1.1, and literally under 1.0', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: 'x\u0085y' }, { rootName: 'r', xmlVersion: '1.1' })).toBe('<r><a>x&#133;y</a></r>');
      expect(yield* renderXml({ a: 'x\u2028y' }, { rootName: 'r', xmlVersion: '1.1' })).toBe('<r><a>x&#8232;y</a></r>');
      expect(yield* renderXml({ '@a': 'x\u0085y' }, { rootName: 'r', xmlVersion: '1.1' })).toBe('<r a="x&#133;y"/>');
      expect(yield* renderXml({ a: 'x\u0085y' }, { rootName: 'r' })).toBe('<r><a>x\u0085y</a></r>');
    })
  );

  it.effect('writes an element with an empty text run as self-closing', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '#text': '' }, { rootName: 'a' })).toBe('<a/>');
    })
  );
});

describe('renderXml(): repeated elements', () => {
  it.effect('repeats the element name once per member', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ tag: ['a', 'b'] }, { rootName: 'r' })).toBe('<r><tag>a</tag><tag>b</tag></r>');
    })
  );

  it.effect('writes a single member without any array marker', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ tag: ['a'] }, { rootName: 'r' })).toBe('<r><tag>a</tag></r>');
    })
  );

  it.effect('keeps an empty array visible as an empty element', () =>
    Effect.gen(function* () {
      // Writing nothing would make a field that was present and empty
      // indistinguishable from one that was never there.
      expect(yield* renderXml({ tag: [] }, { rootName: 'r' })).toBe('<r><tag/></r>');
    })
  );

  it.effect('repeats records too', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ item: [{ n: '1' }, { n: '2' }] }, { rootName: 'r' })).toBe('<r><item><n>1</n></item><item><n>2</n></item></r>');
    })
  );

  it.effect('wraps a root array in the root element, since a document has one root', () =>
    Effect.gen(function* () {
      expect(yield* renderXml(['a', 'b'], { rootName: 'r' })).toBe('<r><item>a</item><item>b</item></r>');
    })
  );

  it.effect('names the members of a root array with itemName', () =>
    Effect.gen(function* () {
      expect(yield* renderXml(['a'], { rootName: 'r', itemName: 'entry' })).toBe('<r><entry>a</entry></r>');
    })
  );

  it.effect('flattens a nested array into the same repeated element', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ tag: [['a', 'b'], ['c']] }, { rootName: 'r' })).toBe('<r><tag>a</tag><tag>b</tag><tag>c</tag></r>');
    })
  );
});

describe('renderXml(): pretty printing', () => {
  it.effect('puts every child on its own line', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: '1', b: '2' }, { rootName: 'r', format: true })).toBe('<r>\n  <a>1</a>\n  <b>2</b>\n</r>\n');
    })
  );

  it.effect('indents by depth', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: { b: '1' } }, { rootName: 'r', format: true })).toBe('<r>\n  <a>\n    <b>1</b>\n  </a>\n</r>\n');
    })
  );

  it.effect('puts each member of a repeated element on its own line', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ tag: ['a', 'b'] }, { rootName: 'r', format: true })).toBe('<r>\n  <tag>a</tag>\n  <tag>b</tag>\n</r>\n');
    })
  );

  it.effect('honours a custom indent', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: '1' }, { rootName: 'r', format: true, indent: '\t' })).toBe('<r>\n\t<a>1</a>\n</r>\n');
    })
  );

  it.effect('gives text its own line when the element also has children', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ '#text': 'hi', b: 'x' }, { rootName: 'a', format: true })).toBe('<a>\n  hi\n  <b>x</b>\n</a>\n');
    })
  );

  it.effect('leaves an element with only text on one line', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ a: '1' }, { rootName: 'r', format: true })).toBe('<r>\n  <a>1</a>\n</r>\n');
    })
  );
});

layer(Layer.empty)('renderXml(): key order', it => {
  it.effect('keeps declaration order by default', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ z: '1', a: '2' }, { rootName: 'r' })).toBe('<r><z>1</z><a>2</a></r>');
    })
  );

  it.effect('sorts keys when asked, which is what a snapshot test needs', () =>
    Effect.gen(function* () {
      expect(yield* renderXml({ z: '1', a: '2' }, { rootName: 'r', sortKeys: true })).toBe('<r><a>2</a><z>1</z></r>');
    })
  );
});

describe('the escaping helpers', () => {
  it.effect('escape the XML-unsafe characters and nothing else', () =>
    Effect.sync(() => {
      expect(escapeText('a<b>&c"d\'e')).toBe('a&lt;b&gt;&amp;c&quot;d&apos;e');
      expect(escapeAttribute('a<b>&c"d\'e')).toBe('a&lt;b&gt;&amp;c&quot;d&apos;e');
    })
  );

  it.effect('leave a string with nothing to escape untouched', () =>
    Effect.sync(() => {
      expect(escapeText('plain text')).toBe('plain text');
    })
  );

  it.effect('escape an ampersand once, never twice', () =>
    Effect.sync(() => {
      expect(escapeText('&amp;')).toBe('&amp;amp;');
      expect(escapeText('&')).toBe('&amp;');
    })
  );

  it.effect('return the very same string when there is nothing to escape, so a caller can skip a copy', () =>
    Effect.sync(() => {
      const clean = 'nothing here needs escaping';
      expect(escapeText(clean)).toBe(clean);
      expect(escapeAttribute(clean)).toBe(clean);
      expect(escapeText('')).toBe('');
    })
  );
});

describe('renderXml(): keys named after Object.prototype members', () => {
  it.effect('writes own keys with those names as ordinary elements', () =>
    Effect.gen(function* () {
      const record: Record<string, XmlValue> = Object.create(null);
      record['constructor'] = 'c';
      record['toString'] = 't';
      record['hasOwnProperty'] = 'h';
      record['__proto__'] = 'p';
      record['valueOf'] = 'v';
      expect(yield* renderXml(record, { rootName: 'r' })).toBe(
        '<r><constructor>c</constructor><toString>t</toString><hasOwnProperty>h</hasOwnProperty><__proto__>p</__proto__><valueOf>v</valueOf></r>'
      );
    })
  );

  it.effect('writes an own __proto__ key held by a plain record', () =>
    Effect.gen(function* () {
      const record: Record<string, XmlValue> = {};
      Object.defineProperty(record, '__proto__', { configurable: true, enumerable: true, value: 'x', writable: true });
      record['constructor'] = 'y';
      expect(yield* renderXml(record, { rootName: 'r' })).toBe('<r><__proto__>x</__proto__><constructor>y</constructor></r>');
      expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    })
  );
});
