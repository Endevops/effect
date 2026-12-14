import type * as SchemaAST from 'effect/SchemaAST';

import { decoderFor } from '@distilled.cloud/core/response-validation-strict';
import * as S from '@distilled.cloud/core/schema-lite';
import { expect, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Str from 'effect/String';

import { Validate } from './traits.ts';

it.effect('accepts strings inside the spec length bounds and rejects those outside', () =>
  Effect.sync(() => {
    const decode = decoderFor(Validate('field', { length: { min: 1, max: 20 } })(S.String).ast as unknown as SchemaAST.AST, false);
    expect(decode('INV-1')).toBeUndefined();
    expect(decode('')).toBeDefined();
    expect(decode(Str.repeat(21)('x'))).toBeDefined();
    expect(decode(42)).toBeDefined();
  })
);

it.effect('applies the country pattern to strings', () =>
  Effect.sync(() => {
    const decode = decoderFor(Validate('field', { pattern: '^[a-z]{2}$' })(S.String).ast as unknown as SchemaAST.AST, false);
    expect(decode('fr')).toBeUndefined();
    expect(decode('FR')).toBeDefined();
    expect(decode('fra')).toBeDefined();
  })
);

it.effect('applies numeric ranges', () =>
  Effect.sync(() => {
    const decode = decoderFor(Validate('field', { range: { min: 0, max: 2000 } })(S.Number).ast as unknown as SchemaAST.AST, false);
    expect(decode(100)).toBeUndefined();
    expect(decode(-1)).toBeDefined();
    expect(decode(2001)).toBeDefined();
    expect(decode('100')).toBeDefined();
  })
);

it.effect('applies array length bounds to lite arrays', () =>
  Effect.sync(() => {
    const decode = decoderFor(Validate('field', { length: { min: 1 } })(S.Array(S.String)).ast as unknown as SchemaAST.AST, false);
    expect(decode(['a'])).toBeUndefined();
    expect(decode([])).toBeDefined();
    expect(decode('a')).toBeDefined();
  })
);

it.effect('supports the data-last Validate form', () =>
  Effect.sync(() => {
    const constraint = { pattern: '^[a-z]{2}$' } as const;
    const dataLast = decoderFor(Validate('field')(constraint)(S.String).ast as unknown as SchemaAST.AST, false);
    const dataFirst = decoderFor(Validate('field', constraint)(S.String).ast as unknown as SchemaAST.AST, false);
    expect(dataLast('fr')).toBeUndefined();
    expect(dataFirst('fr')).toBeUndefined();
    expect(dataLast('FR')).toBeDefined();
    expect(dataFirst('FR')).toBeDefined();
  })
);
