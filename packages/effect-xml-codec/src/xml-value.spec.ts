import { assert, describe, expect, it, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';

import type { XmlRecord } from '#/xml-value.ts';

import { isXmlValue, XmlValue } from '#/xml-value.ts';

const decodeXmlValue = Schema.decodeEffect(XmlValue);
const decodeXmlValueUnknown = Schema.decodeUnknownEffect(XmlValue);

describe('isXmlValue()', () => {
  it.effect.each([
    '',
    'hello',
    '<not markup>',
    undefined,
    {},
    [],
    { a: { b: 'x' } },
    { '@id': '1', '#text': 'x', child: { n: '1' } },
    ['a', 'b'],
    [{ a: '1' }, { a: '2' }],
    ['a', ['b', ['c']]],
    { a: undefined, b: '1' },
    [['a']],
  ] as const)('accepts character data (%o)', value =>
    Effect.sync(() => {
      expect(isXmlValue(value)).toBe(true);
    })
  );

  it.effect.each([
    1,
    true,
    null,
    10n,
    Symbol('s'),
    { a: 1 },
    { a: null },
    { a: { b: 1 } },
    // new Date(),
    // new Set(),
    // new Map()
  ] as const)('rejects a scalar that is not character data (%o)', value =>
    Effect.sync(() => {
      expect(isXmlValue(value)).toBe(false);
    })
  );

  it.effect('rejects a value nested past its depth limit rather than exhausting the stack', () =>
    Effect.sync(() => {
      let deep: XmlValue = 'x';
      for (let i = 0; i < 2000; i++) deep = { nest: deep };
      expect(isXmlValue(deep)).toBe(false);
    })
  );

  it.effect('rejects a self-referential value rather than walking it forever', () =>
    Effect.sync(() => {
      const cyclic: Record<string, unknown> = { a: 'x' };
      cyclic['self'] = cyclic;
      expect(isXmlValue(cyclic)).toBe(false);
    })
  );

  it.effect('rejects a self-referential array rather than walking it forever', () =>
    Effect.sync(() => {
      const cyclic: Array<unknown> = ['a'];
      cyclic.push(cyclic);
      expect(isXmlValue(cyclic)).toBe(false);
    })
  );
});

layer(Layer.empty)('the XmlValue schema', it => {
  it.effect('accepts a value that is one', () =>
    Effect.gen(function* () {
      expect(yield* decodeXmlValue({ book: { '@id': '1', title: 'Dune' } })).toEqual({ book: { '@id': '1', title: 'Dune' } });
    })
  );

  it.effect('rejects a value that is not one', () =>
    Effect.gen(function* () {
      const result = yield* decodeXmlValueUnknown({ book: 42 }).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});

describe('the XmlRecord type', () => {
  it.effect('describes a document, so a value can be written without a cast', () =>
    Effect.sync(() => {
      const document: XmlRecord = { book: { '@id': '1', title: 'Dune', tag: ['a', 'b'] } };
      expect(Predicate.isReadonlyObject(document)).toBe(true);
    })
  );
});
