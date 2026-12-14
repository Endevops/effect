/**
 * @description Specs for the key conventions and the name resolver: which key is an attribute, which is character data, and what happens to a field
 * name that is not a legal XML name.
 */

import { assert, describe, expect, it, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';

import { ATTRIBUTE_PREFIX, attributeName, isAttributeKey, isQName, isReservedKey, isTextKey, resolveName, TEXT_KEY } from '#/index.ts';

describe('the attribute prefix', () => {
  it.effect('is the single character the convention documents', () =>
    Effect.sync(() => {
      expect(ATTRIBUTE_PREFIX).toEqual('@');
    })
  );

  it.effect('recognises a prefixed key', () =>
    Effect.sync(() => {
      expect(isAttributeKey('@id')).toEqual(true);
      expect(isAttributeKey('@xmlns')).toEqual(true);
      expect(isAttributeKey('@a-b.c')).toEqual(true);
    })
  );

  it.effect('does not recognise a bare prefix, because it names nothing', () =>
    Effect.sync(() => {
      // `@` on its own has no name after it, so treating it as an attribute would
      // produce an attribute with an empty name — a document nothing can read.
      expect(isAttributeKey('@')).toEqual(false);
    })
  );

  it.effect('does not recognise an unprefixed key', () =>
    Effect.sync(() => {
      expect(isAttributeKey('id')).toEqual(false);
      expect(isAttributeKey('title')).toEqual(false);
      expect(isAttributeKey('')).toEqual(false);
    })
  );

  it.effect('does not mistake a character data key for an attribute', () =>
    Effect.sync(() => {
      expect(isAttributeKey(TEXT_KEY)).toEqual(false);
    })
  );

  it.effect('recovers the attribute name from the key', () =>
    Effect.sync(() => {
      expect(attributeName('@id')).toEqual('id');
      expect(attributeName('@xmlns')).toEqual('xmlns');
    })
  );
});

describe('the text key', () => {
  it.effect('is the reserved key the convention documents', () =>
    Effect.sync(() => {
      expect(TEXT_KEY).toEqual('#text');
    })
  );

  it.effect('recognises only itself', () =>
    Effect.sync(() => {
      expect(isTextKey(TEXT_KEY)).toEqual(true);
      expect(isTextKey('#text2')).toEqual(false);
      expect(isTextKey('text')).toEqual(false);
    })
  );

  it.effect('is reserved', () =>
    Effect.sync(() => {
      expect(isReservedKey(TEXT_KEY)).toEqual(true);
      expect(isReservedKey('@id')).toEqual(false);
      expect(isReservedKey('title')).toEqual(false);
    })
  );
});

layer(Layer.empty)('resolve()', it => {
  it.effect('leaves a legal name alone', () =>
    Effect.gen(function* () {
      expect(yield* resolveName('title')).toEqual('title');
      expect(yield* resolveName('_private')).toEqual('_private');
      expect(yield* resolveName('a-b.c')).toEqual('a-b.c');
    })
  );

  it.effect('leaves a prefixed name alone, prefix included', () =>
    Effect.gen(function* () {
      expect(yield* resolveName('soap:Envelope')).toEqual('soap:Envelope');
      expect(yield* resolveName('xml:lang')).toEqual('xml:lang');
    })
  );

  it.effect('leaves a non-ASCII legal name alone', () =>
    Effect.gen(function* () {
      expect(yield* resolveName('café')).toEqual('café');
    })
  );

  it.effect('repairs an illegal name by default', () =>
    Effect.gen(function* () {
      expect(yield* resolveName('not a name')).toEqual('not_a_name');
      expect(yield* resolveName('1st')).toEqual('_1st');
      expect(yield* resolveName('-leading')).toEqual('_-leading');
    })
  );

  it.effect('keeps a namespace prefix through a repair rather than dropping it', () =>
    Effect.gen(function* () {
      // Repairing with the `name` production keeps colons; repairing with `ncName`
      // would turn `soap:Envelope` into `soapEnvelope` and silently lose the
      // prefix, which is a different name rather than a fixed one.
      expect(yield* resolveName('soap:Envelope room')).toEqual('soap:Envelope_room');
    })
  );

  it.effect('writes an illegal name unchanged in ignore mode', () =>
    Effect.gen(function* () {
      expect(yield* resolveName('not a name', { mode: 'ignore' })).toEqual('not a name');
    })
  );

  it.effect('fails an illegal name in error mode, naming the reason', () =>
    Effect.gen(function* () {
      const result = yield* resolveName('not a name', { mode: 'error' }).pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/Invalid XML name "not a name"/);
      expect(result.failure.message).toMatch(/not a valid NameChar/);
    })
  );

  it.effect('accepts a legal name in error mode', () =>
    Effect.gen(function* () {
      expect(yield* resolveName('title', { mode: 'error' })).toEqual('title');
    })
  );

  it.effect('rejects a name that is only legal in XML 1.1 when 1.0 was asked for', () =>
    Effect.gen(function* () {
      // U+0487 is a combining mark: a legal NameChar in 1.1, not in 1.0.
      const combining = 'a\u0487';
      expect(yield* resolveName(combining, { mode: 'error', xmlVersion: '1.1' })).toEqual(combining);
      const result = yield* resolveName(combining, { mode: 'error', xmlVersion: '1.0' }).pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure.message).toMatch(/Invalid XML name/);
    })
  );
});

describe('isQName()', () => {
  it.effect.each(['title', 'a-b', 'a.b', 'ns:x', 'café'])('accepts what the resolver leaves alone (%s)', name =>
    Effect.gen(function* () {
      expect(isQName(name)).toEqual(true);
      expect(yield* resolveName(name)).toEqual(name);
    })
  );

  it.effect.each(['1bad', 'a b', '', '-lead'])('rejects what the resolver has to rewrite (%s)', name =>
    Effect.gen(function* () {
      expect(isQName(name)).toEqual(false);
      expect(yield* resolveName(name)).not.toEqual(name);
    })
  );

  it.effect.each([
    ['a:b', true],
    ['a:b:c', false],
  ] as const)('allows at most one colon, which is what separates a QName from a Name (%s = %b)', ([name, expected]) =>
    Effect.sync(() => {
      expect(isQName(name)).toEqual(expected);
    })
  );

  it.effect('agrees with the resolver about XML 1.1 names', () =>
    Effect.sync(() => {
      // U+0487 is a combining mark: legal in 1.1, not in 1.0.
      expect(isQName('a\u0487', { xmlVersion: '1.1' })).toEqual(true);
      expect(isQName('a\u0487', { xmlVersion: '1.0' })).toEqual(false);
    })
  );
});
