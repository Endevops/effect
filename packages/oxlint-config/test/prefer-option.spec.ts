import { describe, it } from 'vite-plus/test';

import { expectClean, expectReported, expectReportedCount } from './harness.ts';

const rule = 'prefer-option';
const at = (source: string) => `import { Option } from 'effect';\n${source}`;

describe('endevops/prefer-option', () => {
  it('reports a return type that unions in null', () => {
    expectReported(rule, at('export const find = (id: string): { name: string } | null => null;'), /Return type includes `null`/u);
  });

  it('reports a return type that unions in undefined', () => {
    expectReported(rule, at('export const find = (id: string): string | undefined => undefined;'), /Return type includes `undefined`/u);
  });

  it('reports a return type that carries both null and undefined once', () => {
    expectReportedCount(rule, at('export function find(id: string): string | null | undefined {\n  return undefined;\n}'), 1);
  });

  it('reports a parameter that accepts null', () => {
    expectReported(rule, at('export const save = (value: string | null) => value;'), /Parameter accepts `null`/u);
  });

  it('allows an optional parameter, which is outside the explicit-union rule', () => {
    expectClean(rule, at('export const save = (value?: string) => value;'));
  });

  it('reports a method signature', () => {
    expectReported(rule, at('export interface Repo {\n  find(id: string): string | null;\n}'), /Return type includes `null`/u);
  });

  it('allows Option in place of the union', () => {
    expectClean(rule, at('export const find = (id: string): Option.Option<string> => Option.none();'));
  });

  it('allows a union without a nullish member', () => {
    expectClean(rule, at('export const pick = (value: string | number): string | number => value;'));
  });

  it('allows nullish members nested inside a type argument', () => {
    expectClean(rule, at('export const save = (values: Array<string | null>): Array<string | null> => values;'));
  });

  it('allows a defaulted parameter, whose declared type is not the union', () => {
    expectClean(rule, at("export const save = (value: string = 'x') => value;"));
  });
});
