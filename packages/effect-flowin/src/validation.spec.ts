import type { Node } from '@distilled.cloud/core/schema-lite-impl';
import type { AST } from 'effect/SchemaAST';

import { decoderFor } from '@distilled.cloud/core/response-validation-strict';
import * as S from '@distilled.cloud/core/schema-lite';
import { expect, it } from '@effect/vitest';
import * as Str from 'effect/String';

import { Validate } from './traits.ts';

// Lite nodes have the same shape as Effect ASTs, but core types its decoder against the real AST.
const asAst = (node: Node): AST => node as unknown as AST;

const check = (schema: { readonly ast: Node }, constraint: Parameters<typeof Validate>[1]) =>
  decoderFor(asAst(Validate('field', constraint)(schema).ast), false);

it('accepts strings inside the spec length bounds and rejects those outside', () => {
  const decode = check(S.String, { length: { min: 1, max: 20 } });
  expect(decode('INV-1')).toBeUndefined();
  expect(decode('')).toBeDefined();
  expect(decode(Str.repeat(21)('x'))).toBeDefined();
  expect(decode(42)).toBeDefined();
});

it('applies the country pattern to strings', () => {
  const decode = check(S.String, { pattern: '^[a-z]{2}$' });
  expect(decode('fr')).toBeUndefined();
  expect(decode('FR')).toBeDefined();
  expect(decode('fra')).toBeDefined();
});

it('applies numeric ranges', () => {
  const decode = check(S.Number, { range: { min: 0, max: 2000 } });
  expect(decode(100)).toBeUndefined();
  expect(decode(-1)).toBeDefined();
  expect(decode(2001)).toBeDefined();
  expect(decode('100')).toBeDefined();
});

it('applies array length bounds to lite arrays', () => {
  const decode = check(S.Array(S.String), { length: { min: 1 } });
  expect(decode(['a'])).toBeUndefined();
  expect(decode([])).toBeDefined();
  expect(decode('a')).toBeDefined();
});

it('supports the data-last Validate form', () => {
  const constraint = { pattern: '^[a-z]{2}$' } as const;
  const dataLast = decoderFor(asAst(Validate('field')(constraint)(S.String).ast), false);
  const dataFirst = check(S.String, constraint);
  expect(dataLast('fr')).toBeUndefined();
  expect(dataFirst('fr')).toBeUndefined();
  expect(dataLast('FR')).toBeDefined();
  expect(dataFirst('FR')).toBeDefined();
});
