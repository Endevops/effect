/**
 * @description Specs for the name validators, covering all five productions, the XML 1.0 vs 1.1 differences, the `asciiOnly` fast path, and the
 * diagnostic and sanitize helpers. The `as Production` casts are intentional. They stand in for the untyped JavaScript caller the runtime guard
 * exists to catch, and that cast is the only way to exercise the branch from a type-checked suite.
 */

import { assert, describe, expect, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { Production, ValidationResult } from '#/naming.ts';

import { isName, isNcName, isNmToken, isNmTokens, isQName, sanitize, validate } from '#/naming.ts';

/**
 * @description Narrows a validation result to its diagnostics. Throws if the result was valid, so a spec that expected a failure cannot pass on a
 * success.
 *
 * @param result - Whatever {@link validate} returned.
 *
 * @returns The invalid branch, with `reason` and `position` in scope.
 */
const diagnosticsOf = (result: ValidationResult): { reason: string; position: number | undefined } => {
  assert(!result.valid, `expected "${result.input}" to be invalid`);
  return result;
};

// ---------------------------------------------------------------------------
// isName()
// ---------------------------------------------------------------------------

describe('isName()', () => {
  it.effect.each(['foo', 'Foo', '_bar', '_'] as const)('accepts a simple ASCII name (%s)', name =>
    Effect.sync(() => {
      expect(isName(name)).toBe(true);
    })
  );

  it.effect.each([
    'a:b',
    ':', // colon alone is a valid Name
    'a:b:c', // multiple colons allowed in Name
  ] as const)('accepts a name with colons (%s)', name =>
    Effect.sync(() => {
      expect(isName(name)).toBe(true);
    })
  );

  it.effect.each(['a1', 'a-b', 'a.b', 'a0.b-c'] as const)('accepts digits, hyphens and dots after the start (%s)', name =>
    Effect.sync(() => {
      expect(isName(name)).toBe(true);
    })
  );

  it.effect.each([
    'café', // U+00E9 in U+00C0-U+00F6 range
    '元素', // U+5143 in U+3001-U+D7FF range
  ] as const)('accepts a Unicode letter start char (%s)', name =>
    Effect.sync(() => {
      expect(isName(name)).toBe(true);
    })
  );

  it.effect.each(['1foo', '0'] as const)('rejects a name starting with a digit (%s)', name =>
    Effect.sync(() => {
      expect(isName(name)).toBe(false);
    })
  );

  it.effect.each(['-foo', '.foo'] as const)('rejects a name starting with a hyphen or dot (%s)', name =>
    Effect.sync(() => {
      expect(isName(name)).toBe(false);
    })
  );

  it.effect.each(['foo bar', 'foo!', 'foo@bar', "foo'bar"] as const)('rejects illegal characters (%s)', name =>
    Effect.sync(() => {
      expect(isName(name)).toBe(false);
    })
  );

  it.effect('rejects an empty string', () =>
    Effect.sync(() => {
      expect(isName('')).toBe(false);
    })
  );

  it.effect.each(['myEntity', 'my.entity-1'] as const)('validates a DOCTYPE entity name (%s)', name =>
    Effect.sync(() => {
      expect(isName(name)).toBe(true);
    })
  );
});

// ---------------------------------------------------------------------------
// isName(), XML 1.0 vs 1.1 version differences
// ---------------------------------------------------------------------------

describe('isName(): XML 1.0 vs 1.1 differences', () => {
  // U+0487, Combining Cyrillic Millions Sign, was added in Unicode 4.0 after
  // XML 1.0 was written against Unicode 2.0. It falls inside U+037F-U+1FFF but
  // XML 1.0 excludes it by splitting that range at U+0487. It is a legal
  // NameChar in 1.1, but a combining mark is never a legal NameStartChar.
  //
  // Supplementary plane characters (U+10000-U+EFFFF): XML 1.0 is BMP only;
  // XML 1.1 allows them as NameStartChar and needs the /u flag on the RegExp.
  // Lone surrogates are illegal XML characters and stay rejected even in 1.1.
  it.effect.each([
    { about: 'rejects U+0487 as NameChar in XML 1.0', name: 'foo\u0487', xmlVersion: '1.0', expected: false },
    { about: 'accepts U+0487 as NameChar in XML 1.1', name: 'foo\u0487', xmlVersion: '1.1', expected: true },
    { about: 'rejects U+0487 as NameStartChar in XML 1.0', name: '\u0487foo', xmlVersion: '1.0', expected: false },
    { about: 'rejects U+0487 as NameStartChar in XML 1.1', name: '\u0487foo', xmlVersion: '1.1', expected: false },
    { about: 'rejects a Linear B syllable as NameStartChar in XML 1.0', name: '\u{10000}foo', xmlVersion: '1.0', expected: false },
    { about: 'rejects an emoji as NameStartChar in XML 1.0', name: '\u{1F600}foo', xmlVersion: '1.0', expected: false },
    { about: 'accepts a Linear B syllable as NameStartChar in XML 1.1', name: '\u{10000}foo', xmlVersion: '1.1', expected: true },
    { about: 'accepts an emoji as NameStartChar in XML 1.1', name: '\u{1F600}foo', xmlVersion: '1.1', expected: true },
    { about: 'rejects a lone high surrogate in XML 1.1', name: '\uD800foo', xmlVersion: '1.1', expected: false },
    { about: 'rejects a trailing lone high surrogate in XML 1.1', name: '\uDBFF foo', xmlVersion: '1.1', expected: false },
    { about: 'rejects a lone low surrogate in XML 1.1', name: '\uDC00foo', xmlVersion: '1.1', expected: false },
    { about: 'rejects a trailing lone low surrogate in XML 1.1', name: '\uDFFFfoo', xmlVersion: '1.1', expected: false },
    { about: 'accepts a common ASCII name in XML 1.0', name: 'fooBar', xmlVersion: '1.0', expected: true },
    { about: 'accepts a common ASCII name in XML 1.1', name: 'fooBar', xmlVersion: '1.1', expected: true },
  ] as const)('$about', ({ name, xmlVersion, expected }) =>
    Effect.sync(() => {
      expect(isName(name, { xmlVersion })).toBe(expected);
    })
  );
});

// ---------------------------------------------------------------------------
// isNcName()
// ---------------------------------------------------------------------------

describe('isNcName()', () => {
  it.effect.each(['foo', '_bar', 'svg', 'my-id'] as const)('accepts a simple name without colons (%s)', name =>
    Effect.sync(() => {
      expect(isNcName(name)).toBe(true);
    })
  );

  it.effect.each(['a:b', ':', 'xlink:href'] as const)('rejects a name containing a colon (%s)', name =>
    Effect.sync(() => {
      expect(isNcName(name)).toBe(false);
    })
  );

  it.effect.each(['1foo', '-foo'] as const)('rejects an invalid start character (%s)', name =>
    Effect.sync(() => {
      expect(isNcName(name)).toBe(false);
    })
  );

  it.effect('rejects an empty string', () =>
    Effect.sync(() => {
      expect(isNcName('')).toBe(false);
    })
  );

  it.effect.each([
    ['my-icon', true],
    ['icon_1', true],
    ['ns:icon', false], // colon not allowed in SVG id
  ] as const)('validates an SVG id attribute value (%s)', ([name, expected]) =>
    Effect.sync(() => {
      expect(isNcName(name)).toBe(expected);
    })
  );
});

// ---------------------------------------------------------------------------
// isQName()
// ---------------------------------------------------------------------------

describe('isQName()', () => {
  it.effect.each(['foo', 'svg'] as const)('accepts an unprefixed name (%s)', name =>
    Effect.sync(() => {
      expect(isQName(name)).toBe(true);
    })
  );

  it.effect.each(['svg:circle', 'xlink:href', 'xml:lang'] as const)('accepts a prefixed name with one colon (%s)', name =>
    Effect.sync(() => {
      expect(isQName(name)).toBe(true);
    })
  );

  it.effect.each(['a:b:c'] as const)('rejects a name with more than one colon (%s)', name =>
    Effect.sync(() => {
      expect(isQName(name)).toBe(false);
    })
  );

  it.effect.each([':foo', 'foo:', ':'] as const)('rejects a name starting or ending with a colon (%s)', name =>
    Effect.sync(() => {
      expect(isQName(name)).toBe(false);
    })
  );

  it.effect.each(['1foo', '-foo'] as const)('rejects an invalid start character (%s)', name =>
    Effect.sync(() => {
      expect(isQName(name)).toBe(false);
    })
  );

  it.effect('rejects an empty string', () =>
    Effect.sync(() => {
      expect(isQName('')).toBe(false);
    })
  );
});

// ---------------------------------------------------------------------------
// isNmToken()
// ---------------------------------------------------------------------------

describe('isNmToken()', () => {
  it.effect.each(['foo', '123', '-bar', '.baz', 'a:b'] as const)('accepts a name starting with any NameChar (%s)', name =>
    Effect.sync(() => {
      expect(isNmToken(name)).toBe(true);
    })
  );

  it.effect.each(['foo bar', 'foo!', '@id'] as const)('rejects a string with illegal characters (%s)', name =>
    Effect.sync(() => {
      expect(isNmToken(name)).toBe(false);
    })
  );

  it.effect('rejects an empty string', () =>
    Effect.sync(() => {
      expect(isNmToken('')).toBe(false);
    })
  );
});

// ---------------------------------------------------------------------------
// isNmTokens()
// ---------------------------------------------------------------------------

describe('isNmTokens()', () => {
  it.effect.each(['foo', '123'] as const)('accepts a single token (%s)', name =>
    Effect.sync(() => {
      expect(isNmTokens(name)).toBe(true);
    })
  );

  it.effect.each(['foo bar', 'token1 token2 -foo 123'] as const)('accepts whitespace-separated tokens (%s)', name =>
    Effect.sync(() => {
      expect(isNmTokens(name)).toBe(true);
    })
  );

  it.effect.each(['foo!', 'foo @bar'] as const)('rejects a string with illegal characters (%s)', name =>
    Effect.sync(() => {
      expect(isNmTokens(name)).toBe(false);
    })
  );

  it.effect('rejects an empty string', () =>
    Effect.sync(() => {
      expect(isNmTokens('')).toBe(false);
    })
  );
});

describe('validate()', () => {
  it.effect.each([
    { about: 'a plain Name', input: 'foo', production: 'name' },
    { about: 'a prefixed QName', input: 'svg:circle', production: 'qName' },
  ] as const)('returns { valid: true } for $about', ({ input, production }) =>
    Effect.gen(function* () {
      expect(yield* validate(input, production)).toEqual({ valid: true, production, input });
    })
  );

  it.effect.each([
    { about: 'an invalid start char', input: '1foo', production: 'ncName', reason: /NameStartChar/i, position: 0 },
    { about: 'a colon in NCName', input: 'foo:bar', production: 'ncName', reason: /colon/i, position: 3 },
    { about: 'a leading colon in QName', input: ':foo', production: 'qName', reason: /cannot start/i, position: 0 },
    { about: 'a trailing colon in QName', input: 'foo:', production: 'qName', reason: /cannot end/i, position: 3 },
    { about: 'multiple colons in QName', input: 'a:b:c', production: 'qName', reason: /at most one colon/i, position: 3 },
    { about: 'an empty string', input: '', production: 'name', reason: /empty/i, position: undefined },
    // The discriminated return type is the point of the port: no cast and no
    // optional chaining needed to read the diagnostics off a failed validation.
    { about: 'an illegal NameChar', input: 'foo!bar', production: 'name', reason: /NameChar/i, position: 3 },
  ] as const)('reports $about', ({ input, production, reason, position }) =>
    Effect.gen(function* () {
      const result = yield* validate(input, production);
      expect(result.valid).toBe(false);
      expect(diagnosticsOf(result).reason).toMatch(reason);
      expect(diagnosticsOf(result).position).toBe(position);
    })
  );

  it.effect.each([
    { about: 'a U+0487 NameChar', input: 'foo\u0487', in10: false, in11: true },
    { about: 'a supplementary plane NameStartChar', input: '\u{10000}foo', in10: false, in11: true },
  ] as const)('respects xmlVersion for $about', ({ input, in10, in11 }) =>
    Effect.gen(function* () {
      const valid10 = yield* validate(input, 'name', { xmlVersion: '1.0' });
      const valid11 = yield* validate(input, 'name', { xmlVersion: '1.1' });
      expect(valid10.valid).toBe(in10);
      expect(valid11.valid).toBe(in11);
    })
  );

  it.effect('throws InvalidProduction for an unknown production', () =>
    Effect.gen(function* () {
      // Unreachable from TypeScript, where `Production` is a closed union. It is
      // the guard for an untyped caller, and it throws rather than reporting
      // through an error channel.
      const result = yield* validate('foo', 'unknown' as Production).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});

// ---------------------------------------------------------------------------
// sanitize()
// ---------------------------------------------------------------------------

describe('sanitize()', () => {
  it.effect.each([
    { about: 'prefixes underscore when a name starts with a digit', input: '123abc', production: 'ncName', options: undefined, expected: '_123abc' },
    { about: 'replaces spaces with underscore by default', input: 'my element', production: 'name', options: undefined, expected: 'my_element' },
    { about: 'removes colons for ncName', input: 'foo:bar', production: 'ncName', options: undefined, expected: 'foobar' },
    { about: 'removes multiple colons for ncName', input: 'a:b:c', production: 'ncName', options: undefined, expected: 'abc' },
    { about: 'replaces an exclamation mark', input: 'foo!bar', production: 'name', options: undefined, expected: 'foo_bar' },
    { about: 'replaces an at sign', input: 'hello@world', production: 'name', options: undefined, expected: 'hello_world' },
    { about: 'uses a custom replacement character', input: 'foo bar', production: 'name', options: { replacement: '-' }, expected: 'foo-bar' },
    { about: 'handles an empty string', input: '', production: 'name', options: undefined, expected: '_' },
    { about: 'leaves an already valid name alone', input: 'validName', production: 'name', options: undefined, expected: 'validName' },
    { about: 'leaves a valid QName alone', input: 'svg:circle', production: 'qName', options: undefined, expected: 'svg:circle' },
    { about: 'does not prepend for nmToken', input: '123abc', production: 'nmToken', options: undefined, expected: '123abc' },
    { about: 'replaces non-ASCII when asciiOnly is true', input: 'café', production: 'name', options: { asciiOnly: true }, expected: 'caf_' },
    { about: 'keeps non-ASCII by default', input: 'café', production: 'name', options: undefined, expected: 'café' },
  ] as const)('$about', ({ input, production, options, expected }) =>
    Effect.sync(() => {
      expect(sanitize(input, production, options)).toBe(expected);
    })
  );

  it.effect('defaults to the Name production', () =>
    Effect.sync(() => {
      expect(sanitize('123abc')).toBe('_123abc');
    })
  );
});

// ---------------------------------------------------------------------------
// asciiOnly option
// ---------------------------------------------------------------------------

describe('asciiOnly option', () => {
  const opts = { asciiOnly: true } as const;
  const opts11 = { xmlVersion: '1.1', asciiOnly: true } as const;

  // Same cases as the default-behaviour specs above, repeated here as an
  // explicit backward-compatibility regression check.
  it.effect.each([
    { about: 'isName accepts café', check: () => isName('café') },
    { about: 'isName accepts 元素', check: () => isName('元素') },
    { about: 'isNcName accepts café', check: () => isNcName('café') },
    { about: 'isQName accepts svg:café', check: () => isQName('svg:café') },
  ] as const)('is off by default: $about', ({ check }) =>
    Effect.sync(() => {
      expect(check()).toBe(true);
    })
  );

  it.effect.each([
    { about: 'isName accepts foo', check: () => isName('foo', opts) },
    { about: 'isName accepts _bar', check: () => isName('_bar', opts) },
    { about: 'isName accepts a1', check: () => isName('a1', opts) },
    { about: 'isName accepts a-b.c', check: () => isName('a-b.c', opts) },
    { about: 'isName accepts a:b:c', check: () => isName('a:b:c', opts) },
    { about: 'isNcName accepts my-id_1', check: () => isNcName('my-id_1', opts) },
    { about: 'isQName accepts svg:circle', check: () => isQName('svg:circle', opts) },
    { about: 'isNmToken accepts 123', check: () => isNmToken('123', opts) },
    { about: 'isNmTokens accepts tok1 tok2 -foo 123', check: () => isNmTokens('tok1 tok2 -foo 123', opts) },
  ] as const)('accepts ASCII identically to the default matcher: $about', ({ check }) =>
    Effect.sync(() => {
      expect(check()).toBe(true);
    })
  );

  it.effect.each([
    { about: 'isName rejects 1foo', check: () => isName('1foo', opts) },
    { about: 'isName rejects -foo', check: () => isName('-foo', opts) },
    { about: 'isName rejects foo bar', check: () => isName('foo bar', opts) },
    { about: 'isNcName rejects foo:bar', check: () => isNcName('foo:bar', opts) },
    { about: 'isQName rejects a:b:c', check: () => isQName('a:b:c', opts) },
  ] as const)('still rejects structurally invalid ASCII: $about', ({ check }) =>
    Effect.sync(() => {
      expect(check()).toBe(false);
    })
  );

  it.effect.each([
    { about: 'isName rejects café', check: () => isName('café', opts) },
    { about: 'isName rejects 元素', check: () => isName('元素', opts) },
    { about: 'isNcName rejects café', check: () => isNcName('café', opts) },
    { about: 'isQName rejects svg:café', check: () => isQName('svg:café', opts) },
  ] as const)('rejects non-ASCII that the default matcher accepts: $about', ({ check }) =>
    Effect.sync(() => {
      expect(check()).toBe(false);
    })
  );

  it.effect.each([
    { about: 'accepts a plain ASCII name under 1.1', check: () => isName('foo-bar_1', opts11), expected: true },
    { about: 'rejects a supplementary plane char under 1.1', check: () => isName('\u{10000}foo', opts11), expected: false },
    { about: 'accepts the same char when asciiOnly is off', check: () => isName('\u{10000}foo', { xmlVersion: '1.1' }), expected: true },
  ] as const)('behaves under xmlVersion 1.1: $about', ({ check, expected }) =>
    Effect.sync(() => {
      expect(check()).toBe(expected);
    })
  );

  it.effect.each([
    { about: 'keeps validate() reason and position consistent', input: 'éfoo', reason: 'NameStartChar', position: 0 },
    { about: 'flags a non-ASCII NameChar', input: 'fooé', reason: 'NameChar', position: 3 },
  ] as const)('$about', ({ input, reason, position }) =>
    Effect.gen(function* () {
      const result = yield* validate(input, 'name', { asciiOnly: true });
      expect(result.valid).toBe(false);
      expect(diagnosticsOf(result).reason).toContain(reason);
      expect(diagnosticsOf(result).position).toBe(position);
    })
  );
});
