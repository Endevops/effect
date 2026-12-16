/**
 * @description Specs for the parser: what it reads out of a document, and what it refuses.
 */

import { assert, describe, expect, it } from '@effect/vitest';
import * as Cause from 'effect/Cause';
import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import * as Predicate from 'effect/Predicate';
import * as Record from 'effect/Record';
import * as Result from 'effect/Result';
import * as String from 'effect/String';

import type { XmlValue } from '#/xml-value.ts';

import { XmlParseError } from '#/errors.ts';
import { parseXml, parseXmlDocument } from '#/parse.ts';
import { renderXml } from '#/render.ts';

const isXmlParseError = Predicate.isTagged('XmlParseError');

describe('parseXml(): elements', () => {
  it.effect('reads a child element as a bare string', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><title>Dune</title></r>')).toEqual({ title: 'Dune' });
    })
  );

  it.effect('reads nested elements as records', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><author><first>Frank</first></author></r>')).toEqual({ author: { first: 'Frank' } });
    })
  );

  it.effect('reads a text-only root as a bare string', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>hello</r>')).toBe('hello');
    })
  );

  it.effect('reads a self-closing element as an empty string', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><a/></r>')).toEqual({ a: '' });
    })
  );

  it.effect('reads an element with a space before its close as an empty string', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><a></a></r>')).toEqual({ a: '' });
    })
  );

  it.effect('reads an element with no children as an empty record', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r/>')).toBe('');
      expect(yield* parseXml('<r></r>')).toBe('');
    })
  );

  it.effect('keeps the root name out of the value', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<person><name>Al</name></person>')).toEqual({ name: 'Al' });
    })
  );

  it.effect('reports the root name separately when asked', () =>
    Effect.gen(function* () {
      expect(parseXmlDocument('<person><name>Al</name></person>')).toEqual({ name: 'person', value: { name: 'Al' } });
    })
  );
});

describe('parseXml(): attributes', () => {
  it.effect('reads an attribute into an @-prefixed key', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><a id="1"/></r>')).toEqual({ a: { '@id': '1' } });
    })
  );

  it.effect('reads a namespace declaration like any other attribute', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r xmlns="urn:books"/>')).toEqual({ '@xmlns': 'urn:books' });
    })
  );

  it.effect('reads several attributes', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r a="1" b="2"/>')).toEqual({ '@a': '1', '@b': '2' });
    })
  );

  it.effect('accepts a single-quoted value', () =>
    Effect.gen(function* () {
      expect(yield* parseXml("<r a='1'/>")).toEqual({ '@a': '1' });
    })
  );

  it.effect('accepts a value with spaces and no quotes of its own', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r a="one two"/>')).toEqual({ '@a': 'one two' });
    })
  );

  it.effect('reads an empty attribute value as an empty string', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r a=""/>')).toEqual({ '@a': '' });
    })
  );

  it.effect('puts an element with attributes and text into one record', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r a="1">hello</r>')).toEqual({ '@a': '1', '#text': 'hello' });
    })
  );

  it.effect('decodes a character reference in an attribute value', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r a="&lt;&amp;&quot;"/>')).toEqual({ '@a': '<&"' });
    })
  );

  it.effect('reads a newline written as a character reference back as a newline', () =>
    Effect.gen(function* () {
      // A literal newline in an attribute is normalized to a space by every XML
      // parser, so this is the only spelling that survives.
      expect(yield* parseXml('<r a="x&#10;y"/>')).toEqual({ '@a': 'x\ny' });
    })
  );

  it.effect('repairs an illegal attribute name, the same way the renderer does', () =>
    Effect.gen(function* () {
      // A name that starts with a digit is syntactically a name to the scanner:
      // no whitespace, no `=`. So it reaches the resolver, which rewrites it.
      expect(yield* parseXml('<r 1a="x"/>')).toEqual({ '@_1a': 'x' });
    })
  );

  it.effect('refuses an illegal attribute name in error mode', () =>
    Effect.gen(function* () {
      const result = yield* parseXml('<r 1a="x"/>', { name: 'error' }).pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/is not a legal XML name/);
    })
  );
});

describe('parseXml(): character data', () => {
  it.effect('decodes each of the five predefined entities', () =>
    Effect.gen(function* () {
      // One assertion per entity rather than one for the whole sequence: a single
      // literal holding all five needs both quote characters, and a string that
      // has to be escaped on both sides is a string that gets rewritten by the
      // formatter and then asserts the wrong thing.
      expect(yield* parseXml('<r>&lt;</r>')).toBe('<');
      expect(yield* parseXml('<r>&gt;</r>')).toBe('>');
      expect(yield* parseXml('<r>&amp;</r>')).toBe('&');
      expect(yield* parseXml('<r>&quot;</r>')).toBe('"');
      expect(yield* parseXml('<r>&apos;</r>')).toBe("'");
    })
  );

  it.effect('decodes a numeric character reference', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>&#65;&#x42;</r>')).toBe('AB');
    })
  );

  it.effect('refuses a bare ampersand rather than passing it through as literal text', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r>Smith & Jones</r>'))).message).toMatch(/Unterminated entity reference/);
    })
  );

  it.effect('joins text that a comment interrupts', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>a<!-- note -->b</r>')).toBe('ab');
    })
  );

  it.effect('reads CDATA as the character data it is', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><![CDATA[x&y]]></r>')).toBe('x&y');
    })
  );

  it.effect('joins text and CDATA into one run', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>a<![CDATA[&b]]>c</r>')).toBe('a&bc');
    })
  );

  it.effect('joins character data that a processing instruction interrupts', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>a<?target data?>b</r>')).toBe('ab');
    })
  );

  it.effect('drops the whitespace an indented document is full of', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>\n  <a>1</a>\n  <b>2</b>\n</r>')).toEqual({ a: '1', b: '2' });
    })
  );

  it.effect('drops an element whose only content is whitespace', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>\n  <a>   </a>\n</r>')).toEqual({ a: '' });
    })
  );

  it.effect('keeps whitespace when asked to', () =>
    Effect.gen(function* () {
      // The document has no whitespace around the root, so the only run in it is
      // the leaf's own. With whitespace preserved it survives as the leaf's text.
      expect(yield* parseXml('<r><a>   </a></r>', { preserveWhitespace: true })).toEqual({ a: '   ' });
    })
  );

  it.effect('keeps the whitespace around a document as the element own text when asked to', () =>
    Effect.gen(function* () {
      // A consequence of the model rather than a choice: an element's indentation
      // is character data like any other, and with whitespace preserved it is
      // character data that stays.
      expect(yield* parseXml('<r>\n  <a>1</a>\n</r>', { preserveWhitespace: true })).toEqual({ a: '1', '#text': '\n  \n' });
    })
  );

  it.effect('keeps a space that sits between two words', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>one two</r>')).toBe('one two');
    })
  );

  it.effect('keeps a newline that sits between two words, because it is not only whitespace', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>one\ntwo</r>')).toBe('one\ntwo');
    })
  );
});

describe('parseXml(): strict entity and character references', () => {
  it.effect.each([
    ['<r>&#xFFFE;</r>', /not permitted in XML 1\.0/],
    ['<r>&#xFFFF;</r>', /not permitted in XML 1\.0/],
    ['<r>&# 41;</r>', /Invalid character reference/],
    ['<r>&#X41;</r>', /Invalid character reference/],
    ['<r>&#0x41;</r>', /Invalid character reference/],
    ['<r>&#41zz;</r>', /Invalid character reference/],
    ['<r>&#x;</r>', /Invalid character reference/],
    ['<r>&#;</r>', /Invalid character reference/],
    ['<r>&eacute;</r>', /Unknown entity reference/],
    ['<r>&nosuch;</r>', /Unknown entity reference/],
    ['<r>a & b</r>', /Unterminated entity reference/],
    ['<r>&amp</r>', /Unterminated entity reference/],
    ['<r>&#0;</r>', /not permitted in XML 1\.0/],
    ['<r>&#1;</r>', /not permitted in XML 1\.0/],
    ['<r>&#xD800;</r>', /not permitted in XML 1\.0/],
    ['<r>&#x110000;</r>', /not permitted in XML 1\.0/],
    ['<r>&toString;</r>', /Unknown entity reference/],
    ['<r>&constructor;</r>', /Unknown entity reference/],
    ['<r>&__proto__;</r>', /Unknown entity reference/],
    ['<r>&hasOwnProperty;</r>', /Unknown entity reference/],
    ['<r>&valueOf;</r>', /Unknown entity reference/],
    ['<r a="&constructor;"/>', /Unknown entity reference/],
    ['<r a="&nosuch;"/>', /Unknown entity reference/],
    ['<r a="&#X41;"/>', /Invalid character reference/],
    ['<r a="x & y"/>', /Unterminated entity reference/],
  ] as const)('refuses %s', ([doc, pattern]) =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml(doc))).message).toMatch(pattern);
    })
  );

  it.effect('accepts a reference to a supplementary-plane character', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>&#x1F600;</r>')).toBe('\u{1F600}');
    })
  );

  it.effect('reads literal NEL and LINE SEPARATOR as a newline under XML 1.1, and keeps them literal under 1.0', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>x\u0085y</r>', { xmlVersion: '1.1' })).toBe('x\ny');
      expect(yield* parseXml('<r>x\u2028y</r>', { xmlVersion: '1.1' })).toBe('x\ny');
      expect(yield* parseXml('<r>x\u0085y</r>')).toBe('x\u0085y');
      expect(yield* parseXml('<r>x\u2028y</r>')).toBe('x\u2028y');
    })
  );

  it.effect('reads references to NEL and LINE SEPARATOR as those characters under XML 1.1, and renders them back as references', () =>
    Effect.gen(function* () {
      const nel = yield* parseXml('<r>&#133;</r>', { xmlVersion: '1.1' });
      expect(nel).toBe('\u0085');
      const nelText = yield* renderXml(nel, { rootName: 'r', xmlVersion: '1.1' });
      expect(nelText).toBe('<r>&#133;</r>');
      expect(yield* parseXml(nelText, { xmlVersion: '1.1' })).toBe(nel);

      const ls = yield* parseXml('<r>x&#8232;y</r>', { xmlVersion: '1.1' });
      expect(ls).toBe('x\u2028y');
      const lsText = yield* renderXml(ls, { rootName: 'r', xmlVersion: '1.1' });
      expect(lsText).toBe('<r>x&#8232;y</r>');
      expect(yield* parseXml(lsText, { xmlVersion: '1.1' })).toBe(ls);
    })
  );

  it.effect('lets the xmlVersion option win over the declaration version, which is only validated', () =>
    Effect.gen(function* () {
      // The declaration is validated, but the option decides: a 1.1 declaration does not make &#1; legal under the default 1.0, and a 1.0
      // declaration does not refuse it when 1.1 was asked for.
      expect((yield* Effect.flip(parseXml('<?xml version="1.1"?><r>&#1;</r>'))).message).toMatch(/not permitted in XML 1\.0/);
      expect(yield* parseXml('<?xml version="1.0"?><r>&#1;</r>', { xmlVersion: '1.1' })).toBe('\u0001');
    })
  );

  it.effect('accepts references the other XML version forbids, when that version was asked for', () =>
    Effect.gen(function* () {
      // XML 1.1 permits the C0 controls when written as references; 1.0 does not.
      expect(yield* parseXml('<r>&#1;</r>', { xmlVersion: '1.1' })).toBe('\u0001');
      expect((yield* Effect.flip(parseXml('<r>&#xFFFE;</r>', { xmlVersion: '1.1' }))).message).toMatch(/not permitted in XML 1\.1/);
    })
  );

  it.effect('a parsed value renders and parses back to itself', () =>
    Effect.gen(function* () {
      const value = yield* parseXml('<r a="x&#10;y">a &amp; b &#65;</r>');
      const text = yield* renderXml(value, { rootName: 'r' });
      expect(yield* parseXml(text)).toEqual(value);
    })
  );

  it.effect('a value parsed under XML 1.1 renders and parses back to itself under 1.1', () =>
    Effect.gen(function* () {
      const value = yield* parseXml('<r>&#1;</r>', { xmlVersion: '1.1' });
      const text = yield* renderXml(value, { rootName: 'r', xmlVersion: '1.1' });
      expect(text).toBe('<r>&#1;</r>');
      expect(yield* parseXml(text, { xmlVersion: '1.1' })).toEqual(value);
    })
  );
});

describe('parseXml(): prolog and epilog', () => {
  it.effect('skips an XML declaration', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<?xml version="1.0" encoding="UTF-8"?><r><a>1</a></r>')).toEqual({ a: '1' });
    })
  );

  it.effect('skips a DOCTYPE', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<!DOCTYPE r SYSTEM "r.dtd"><r><a>1</a></r>')).toEqual({ a: '1' });
    })
  );

  it.effect('skips a DOCTYPE with an internal subset', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<!DOCTYPE r [<!ELEMENT r (a)>]><r><a>1</a></r>')).toEqual({ a: '1' });
    })
  );

  it.effect('skips a DOCTYPE whose quoted value holds brackets and a bracket that looks like a subset end', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<!DOCTYPE r [<!ENTITY x "]>">]><r>ok</r>')).toBe('ok');
      expect(yield* parseXml("<!DOCTYPE r SYSTEM 'a>b'><r>ok</r>")).toBe('ok');
    })
  );

  it.effect('refuses a DOCTYPE after the root element', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r>ok</r><!DOCTYPE r>'))).message).toMatch(/not allowed after the root element/);
    })
  );

  it.effect('refuses a second DOCTYPE', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<!DOCTYPE r><!DOCTYPE r><r>ok</r>'))).message).toMatch(/Duplicate DOCTYPE/);
    })
  );

  it.effect('refuses a DOCTYPE when rejectDoctype was asked for', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<!DOCTYPE r><r>ok</r>', { rejectDoctype: true }))).message).toMatch(/DOCTYPE declaration is rejected/);
      expect(yield* parseXml('<r>ok</r>', { rejectDoctype: true })).toBe('ok');
    })
  );

  it.effect('refuses an XML declaration naming a version that does not exist', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<?xml version="9.9"?><r>ok</r>'))).message).toMatch(/unknown XML version "9\.9"/);
    })
  );

  it.effect('reads declaration pseudo-attributes in order, so a version spelled inside a quoted value is not the version', () =>
    Effect.gen(function* () {
      expect(yield* parseXml(`<?xml encoding="version='9.9'" version="1.0"?><r>ok</r>`)).toBe('ok');
    })
  );

  it.effect('refuses an XML declaration with no version', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<?xml encoding="UTF-8"?><r>ok</r>'))).message).toMatch(/missing its version/);
      expect((yield* Effect.flip(parseXml('<?xml?><r>ok</r>'))).message).toMatch(/missing its version/);
    })
  );

  it.effect('refuses an xml processing instruction anywhere but the declaration at the start', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r><?xml version="1.0"?>ok</r>'))).message).toMatch(/reserved/);
      expect((yield* Effect.flip(parseXml('<r><?XML version="1.0"?>ok</r>'))).message).toMatch(/reserved/);
      expect((yield* Effect.flip(parseXml('<r>ok</r><?xml version="9.9"?>'))).message).toMatch(/reserved/);
      expect((yield* Effect.flip(parseXml(' <?xml version="1.0"?><r>ok</r>'))).message).toMatch(/reserved/);
      expect(yield* parseXml('<r><?xml-stylesheet href="x"?>ok</r>')).toBe('ok');
    })
  );

  it.effect('skips comments before and after the root', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<!-- before --><r><a>1</a></r><!-- after -->')).toEqual({ a: '1' });
    })
  );

  it.effect('tolerates whitespace around the document', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('\n\t <r><a>1</a></r> \n ')).toEqual({ a: '1' });
    })
  );

  it.effect('keeps a trailing newline, which is what a pretty-printed document ends with', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r>\n  <a>1</a>\n</r>\n')).toEqual({ a: '1' });
    })
  );
});

describe('parseXml(): repeated elements', () => {
  it.effect('reads one element as a bare value', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><tag>a</tag></r>')).toEqual({ tag: 'a' });
    })
  );

  it.effect('reads two elements as an array', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><tag>a</tag><tag>b</tag></r>')).toEqual({ tag: ['a', 'b'] });
    })
  );

  it.effect('reads three elements as an array', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><tag>a</tag><tag>b</tag><tag>c</tag></r>')).toEqual({ tag: ['a', 'b', 'c'] });
    })
  );

  it.effect('reads repeated elements with attributes', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><i n="1"/><i n="2"/></r>')).toEqual({ i: [{ '@n': '1' }, { '@n': '2' }] });
    })
  );

  it.effect('keeps elements of different names apart', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><a>1</a><b>2</b><a>3</a></r>')).toEqual({ a: ['1', '3'], b: '2' });
    })
  );
});

describe('parseXml(): documents it refuses', () => {
  it.effect('refuses an empty document', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml(''))).message).toBe('Document has no root element');
    })
  );

  it.effect('refuses a document that is only whitespace', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('   \n '))).message).toBe('Document has no root element');
    })
  );

  it.effect('refuses a document that is only a prolog', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<?xml version="1.0"?>'))).message).toBe('Document has no root element');
    })
  );

  it.effect('refuses an unclosed element', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r><a>1</a>'))).message).toBe('Unclosed element <r>');
    })
  );

  it.effect('refuses a closing tag that does not match', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r><a>1</b></r>'))).message).toBe('Closing tag </b> does not match <a>');
    })
  );

  it.effect('refuses content after the root element', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r/><s/>'))).message).toBe('Unexpected content after the root element');
    })
  );

  it.effect('refuses a second root element', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r/><r/>'))).message).toBe('Unexpected content after the root element');
    })
  );

  it.effect('refuses an unterminated comment', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r><!-- oops</r>'))).message).toBe('Unterminated comment');
    })
  );

  it.effect('refuses an unterminated CDATA section', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r><![CDATA[oops</r>'))).message).toBe('Unterminated CDATA section');
    })
  );

  it.effect('refuses an attribute with no equals sign', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r a b="1"/>'))).message).toMatch(/has no "="/);
      expect((yield* Effect.flip(parseXml('<r a/>'))).message).toMatch(/has no "="/);
    })
  );

  it.effect('refuses an attribute whose value is not quoted', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r a=1/>'))).message).toMatch(/has no quoted value/);
    })
  );

  it.effect('refuses an unterminated attribute value', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r a="1/>'))).message).toMatch(/Unterminated value for attribute/);
    })
  );

  it.effect('refuses an unterminated start tag', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r a="1"'))).message).toBe('Unterminated start tag');
    })
  );

  it.effect('refuses a declaration inside an element', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r><!ENTITY x "y"></r>'))).message).toMatch(/not allowed inside an element/);
    })
  );

  it.effect('refuses an unterminated DOCTYPE', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<!DOCTYPE r [<!ENTITY x "y">]'))).message).toBe('Unterminated DOCTYPE declaration');
    })
  );

  it.effect('refuses an element with an undeclared namespace prefix', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r><q:a>x</q:a></r>'))).message).toMatch(/undeclared namespace prefix "q"/i);
    })
  );

  it.effect('reads an undeclared prefix again when strict is turned off', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><q:a>x</q:a></r>', { strict: false })).toEqual({ 'q:a': 'x' });
    })
  );

  it.effect('refuses an attribute with an undeclared namespace prefix', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r q:id="1"/>'))).message).toMatch(/undeclared namespace prefix "q"/i);
    })
  );

  it.effect('refuses two attributes with the same expanded name', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r xmlns:a="urn:x" xmlns:b="urn:x" a:id="1" b:id="2"/>'))).message).toMatch(/duplicate attribute/i);
    })
  );

  it.effect('reads two attributes with the same expanded name again when strict is turned off', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r xmlns:a="urn:x" xmlns:b="urn:x" a:id="1" b:id="2"/>', { strict: false })).toEqual({
        '@a:id': '1',
        '@b:id': '2',
        '@xmlns:a': 'urn:x',
        '@xmlns:b': 'urn:x',
      });
    })
  );

  it.effect('groups repeated elements by expanded name under the first spelling, in document order', () =>
    Effect.gen(function* () {
      const document = '<r><a:i xmlns:a="urn:x">1</a:i><b:i xmlns:b="urn:x">2</b:i><a:i xmlns:a="urn:x">3</a:i></r>';
      expect(yield* parseXml(document, { strict: false })).toEqual({
        'a:i': [
          { '@xmlns:a': 'urn:x', '#text': '1' },
          { '@xmlns:b': 'urn:x', '#text': '2' },
          { '@xmlns:a': 'urn:x', '#text': '3' },
        ],
      });
    })
  );

  it.effect('accepts the predefined xml prefix without a declaration', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r xml:lang="en"><a>x</a></r>')).toEqual({ '@xml:lang': 'en', a: 'x' });
    })
  );

  it.effect('refuses a document nested past the depth limit', () =>
    Effect.gen(function* () {
      // Built rather than written out: a document deep enough to matter is absurd
      // to spell out, and the limit is the thing being tested, not the contents.
      const deep = `${String.repeat(40)('<a>')}x${String.repeat(40)('</a>')}`;
      expect((yield* Effect.flip(parseXml(deep, { maxDepth: 10 }))).message).toMatch(/maxDepth/);
    })
  );

  it.effect('reads a document nested exactly to the limit', () =>
    Effect.gen(function* () {
      const deep = `${String.repeat(10)('<a>')}x${String.repeat(10)('</a>')}`;
      const result = yield* parseXml(deep, { maxDepth: 10 }).pipe(Effect.result);
      expect(Result.isSuccess(result)).toBe(true);
    })
  );

  it.effect('carries the position and the source, so a caller can point at the problem', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(parseXml('<r><a>1</b></r>'));
      expect(error.position).toBe(7);
      expect(error.input).toBe('<r><a>1</b></r>');
      expect(isXmlParseError(error)).toBe(true);
    })
  );

  it.effect('caps the source carried on the failure, so logging it cannot emit a whole large document', () =>
    Effect.gen(function* () {
      const doc = `<r>${String.repeat(5000)('x')}</b>`;
      const error = yield* Effect.flip(parseXml(doc));
      expect(error.input.length).toBeLessThanOrEqual(1024 + '…[truncated]'.length);
      expect(String.endsWith('…[truncated]')(error.input)).toBe(true);
      expect(doc).not.toBe(error.input);
    })
  );

  it.effect('reports the failure through the Effect, not by throwing', () =>
    Effect.gen(function* () {
      const failure = yield* parseXml('<r><a>1</b></r>').pipe(Effect.result);
      const success = yield* parseXml('<r><a>1</a></r>').pipe(Effect.result);
      expect(Result.isFailure(failure)).toBe(true);
      expect(Result.isSuccess(success)).toBe(true);
    })
  );

  it.effect('reports a malformed document as a typed failure rather than a defect', () =>
    Effect.gen(function* () {
      // A parse failure is an expected outcome of reading untrusted text, so it has to land in the error channel. Were it a defect, `catchTag`, `retry` and a
      // fallback would all miss it and the declared `XmlParseError` type would be a lie.
      const exit = yield* Effect.exit(parseXml('<r><a>1</b></r>'));
      expect(Exit.hasDies(exit)).toBe(false);
      assert(Exit.isFailure(exit));
      expect(Cause.squash(exit.cause)).toBeInstanceOf(XmlParseError);
    })
  );

  it.effect('lets a caller recover from a parse failure by tag', () =>
    Effect.gen(function* () {
      const recovered = yield* parseXml('<r><a>1</b></r>').pipe(Effect.catchTag('XmlParseError', () => Effect.succeed({ recovered: true })));
      expect(recovered).toEqual({ recovered: true });
    })
  );
});

describe('parseXml(): a document that cannot be read as XML but should be', () => {
  it.effect('refuses a document whose only fault is an unescaped ampersand', () =>
    Effect.gen(function* () {
      expect((yield* Effect.flip(parseXml('<r><a>Smith & Jones</a></r>'))).message).toMatch(/Unterminated entity reference/);
    })
  );

  it.effect('reads a value that is only spaces, as an empty string', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><a>   </a></r>')).toEqual({ a: '' });
    })
  );

  it.effect('reads a document with no space before a closing tag', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><a>1</a ></r>')).toEqual({ a: '1' });
    })
  );

  it.effect('reads a self-closing tag with a space before the slash', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><a /></r>')).toEqual({ a: '' });
    })
  );
});

describe('parseXml(): elements named after Object.prototype members', () => {
  it.effect('reads them as ordinary children', () =>
    Effect.gen(function* () {
      for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf']) {
        const value = yield* parseXml(`<r><${name}>x</${name}></r>`);
        const record = value as globalThis.Record<string, XmlValue | undefined>;
        expect(Record.has(record, name)).toBe(true);
        expect(record[name]).toBe('x');
        expect(Object.getPrototypeOf(value)).toBeNull();
      }
    })
  );

  it.effect('reads repeated elements named __proto__ as an array', () =>
    Effect.gen(function* () {
      const value = yield* parseXml('<r><__proto__>a</__proto__><__proto__>b</__proto__></r>');
      const record = value as globalThis.Record<string, XmlValue | undefined>;
      expect(Record.has(record, '__proto__')).toBe(true);
      expect(record['__proto__']).toEqual(['a', 'b']);
    })
  );

  it.effect('reads an element named __proto__ carrying attributes and text', () =>
    Effect.gen(function* () {
      const value = yield* parseXml('<r><__proto__ a="1">x</__proto__></r>');
      const record = value as globalThis.Record<string, XmlValue | undefined>;
      const child = record['__proto__'] as globalThis.Record<string, XmlValue | undefined>;
      expect(child['@a']).toBe('1');
      expect(child['#text']).toBe('x');
    })
  );

  it.effect('reads an attribute named constructor', () =>
    Effect.gen(function* () {
      expect(yield* parseXml('<r><a constructor="x">t</a></r>')).toEqual({ a: { '@constructor': 'x', '#text': 't' } });
    })
  );

  it.effect('does not write to Object.prototype', () =>
    Effect.gen(function* () {
      const before = Record.keys(Object.prototype);
      const value = yield* parseXml('<r><__proto__><polluted>yes</polluted></__proto__><constructor><polluted>yes</polluted></constructor></r>');
      expect(Record.keys(Object.prototype)).toEqual(before);
      expect(Record.has(Object.prototype as globalThis.Record<string, unknown>, 'polluted')).toBe(false);
      expect(({} as globalThis.Record<string, unknown>)['polluted']).toBeUndefined();
      const record = value as globalThis.Record<string, XmlValue | undefined>;
      expect(Record.has(record, '__proto__')).toBe(true);
      expect(Object.getPrototypeOf(record)).toBeNull();
    })
  );
});
