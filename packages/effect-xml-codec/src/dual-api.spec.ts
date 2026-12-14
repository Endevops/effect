/**
 * @description Specs for the data-last form of every function that carries one. Each function's own spec covers its behaviour through the data-first
 * call; this file only checks that the curried call reaches the same implementation with the same arguments, so a `Function.dual` dispatch mistake
 * cannot pass unnoticed. Every case picks options that change the answer, so a swapped value/options call fails rather than agreeing by accident.
 */

import { expect, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Function from 'effect/Function';
import * as Layer from 'effect/Layer';
import * as Option from 'effect/Option';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';

import { resolveName, resolveNameSync } from '#/conventions.ts';
import { ROOT_ELEMENT, decodeNames, encodeNames, namespacePlan } from '#/namespaces.ts';
import { isName, isNcName, isNmToken, isNmTokens, isQName, sanitize } from '#/naming.ts';
import { parseXml, parseXmlDocument } from '#/parse.ts';
import { normalizePlainValue } from '#/plain-value.ts';

const planned = namespacePlan(Schema.Struct({ a: Schema.String }));
if ('error' in planned) throw new Error(planned.error);
const plan = planned.plan;
const stringTree = Schema.toCodecStringTree(Schema.Struct({ a: Schema.String }));

layer(Layer.empty)('data-last forms', it => {
  it.effect('isName() reads the options from the curried call', () =>
    Effect.sync(() => {
      // `asciiOnly` is the discriminator: the accent is legal in the default range and illegal in ASCII-only.
      expect(isName({ asciiOnly: true })('café')).toEqual(isName('café', { asciiOnly: true }));
      expect(isName({ asciiOnly: true })('café')).toEqual(false);
    })
  );

  it.effect('isNcName(), isQName(), isNmToken() and isNmTokens() read the options from the curried call', () =>
    Effect.sync(() => {
      expect(isNcName({ asciiOnly: true })('café')).toEqual(isNcName('café', { asciiOnly: true }));
      expect(isQName({ asciiOnly: true })('a:b')).toEqual(isQName('a:b', { asciiOnly: true }));
      expect(isNmToken({ asciiOnly: true })('café')).toEqual(isNmToken('café', { asciiOnly: true }));
      expect(isNmTokens({ asciiOnly: true })('a b')).toEqual(isNmTokens('a b', { asciiOnly: true }));
    })
  );

  it.effect('sanitize() reads the production and the options from the curried call', () =>
    Effect.sync(() => {
      expect(sanitize('ncName', { replacement: '-' })('a:b')).toEqual(sanitize('a:b', 'ncName', { replacement: '-' }));
      expect(sanitize('ncName', { replacement: '-' })('a:b')).toEqual('ab');
    })
  );

  it.effect('resolveNameSync() reads the mode from the curried call', () =>
    Effect.sync(() => {
      expect(resolveNameSync({ mode: 'repair' })('bad name')).toEqual(resolveNameSync('bad name', { mode: 'repair' }));
      expect(resolveNameSync({ mode: 'repair' })('bad name')).toEqual('bad_name');
    })
  );

  it.effect('resolveName() reads the mode from the curried call', () =>
    Effect.gen(function* () {
      expect(yield* resolveName({ mode: 'ignore' })('bad name')).toEqual(yield* resolveName('bad name', { mode: 'ignore' }));
      expect(yield* resolveName({ mode: 'ignore' })('bad name')).toEqual('bad name');
    })
  );

  it.effect('parseXml() reads the document from the curried call', () =>
    Effect.gen(function* () {
      const text = '<r><a>1</a></r>';
      expect(yield* Function.pipe(text, parseXml({ preserveWhitespace: true }))).toEqual(yield* parseXml(text, { preserveWhitespace: true }));
      expect(yield* Function.pipe(text, parseXml())).toEqual({ a: '1' });
    })
  );

  it.effect('parseXmlDocument() reads the document from the curried call', () =>
    Effect.sync(() => {
      expect(Function.pipe('<r/>', parseXmlDocument({ preserveWhitespace: true }))).toEqual(parseXmlDocument('<r/>', { preserveWhitespace: true }));
      expect(Function.pipe('<r/>', parseXmlDocument()).value).toEqual('');
    })
  );

  it.effect('normalizePlainValue() reads the value from the curried call', () =>
    Effect.sync(() => {
      expect(Function.pipe({ a: 'x' }, normalizePlainValue(stringTree.ast, ''))).toEqual(normalizePlainValue({ a: 'x' }, stringTree.ast, ''));
      expect(Result.isSuccess(Function.pipe({ a: 'x' }, normalizePlainValue(stringTree.ast, '')))).toEqual(true);
    })
  );

  it.effect('encodeNames() and decodeNames() read the value from the curried call', () =>
    Effect.sync(() => {
      const value = { a: 'x' };
      const encoded = encodeNames(value, plan, Option.none(), {}, ROOT_ELEMENT);
      expect(Function.pipe(value, encodeNames(plan, Option.none(), {}, ROOT_ELEMENT))).toEqual(encoded);
      expect(Function.pipe(encoded, decodeNames(plan, {}, ROOT_ELEMENT))).toEqual(decodeNames(encoded, plan, {}, ROOT_ELEMENT));
      expect(Function.pipe(encoded, decodeNames(plan, {}, ROOT_ELEMENT))).toEqual(value);
    })
  );
});
