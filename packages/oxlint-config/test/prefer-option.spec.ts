import { describe, expect, it } from 'vite-plus/test';

import { lint } from './harness.ts';

const rule = 'prefer-option';
const module = "import { Option } from 'effect';\n";

const reported = (output: string) => output.includes('endevops(prefer-option)');

describe('endevops/prefer-option', () => {
  it('reports a return type that unions in null', () => {
    const { output, status } = lint(rule, `${module}export const find = (id: string): { name: string } | null => null;`);

    expect(status).toBe(1);
    expect(reported(output)).toBe(true);
  });

  it('reports a return type that unions in undefined', () => {
    const { output } = lint(rule, `${module}export const find = (id: string): string | undefined => undefined;`);

    expect(reported(output)).toBe(true);
  });

  it('reports a return type that carries both null and undefined once', () => {
    const { output } = lint(rule, `${module}export function find(id: string): string | null | undefined {\n  return undefined;\n}`);

    expect(output.split('endevops(prefer-option)')).toHaveLength(2);
  });

  it('reports a parameter that accepts null', () => {
    const { output } = lint(rule, `${module}export const save = (value: string | null) => value;`);

    expect(reported(output)).toBe(true);
  });

  it('allows an optional parameter, which is outside the explicit-union rule', () => {
    const { status } = lint(rule, `${module}export const save = (value?: string) => value;`);

    expect(status).toBe(0);
  });

  it('reports a method signature', () => {
    const { output } = lint(rule, `${module}export interface Repo {\n  find(id: string): string | null;\n}`);

    expect(reported(output)).toBe(true);
  });

  it('allows Option in place of the union', () => {
    const { output, status } = lint(rule, `${module}export const find = (id: string): Option.Option<string> => Option.none();`);

    expect(output).not.toContain('endevops(prefer-option)');
    expect(status).toBe(0);
  });

  it('allows a union without a nullish member', () => {
    const { status } = lint(rule, `${module}export const pick = (value: string | number): string | number => value;`);

    expect(status).toBe(0);
  });

  it('allows nullish members nested inside a type argument', () => {
    const { status } = lint(rule, `${module}export const save = (values: Array<string | null>): Array<string | null> => values;`);

    expect(status).toBe(0);
  });

  it('allows a defaulted parameter, whose declared type is not the union', () => {
    const { status } = lint(rule, `${module}export const save = (value: string = 'x') => value;`);

    expect(status).toBe(0);
  });
});
