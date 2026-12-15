import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

const at = (source: string) => `import { Option } from 'effect';\n${source}`;

describe('endevops/prefer-option', () => {
  runRule('prefer-option', {
    valid: [
      { name: 'allows an optional parameter, which is outside the explicit-union rule', code: at('export const save = (value?: string) => value;') },
      { name: 'allows Option in place of the union', code: at('export const find = (id: string): Option.Option<string> => Option.none();') },
      { name: 'allows a union without a nullish member', code: at('export const pick = (value: string | number): string | number => value;') },
      {
        name: 'allows nullish members nested inside a type argument',
        code: at('export const save = (values: Array<string | null>): Array<string | null> => values;'),
      },
      { name: 'allows a defaulted parameter, whose declared type is not the union', code: at("export const save = (value: string = 'x') => value;") },
    ],
    invalid: [
      {
        name: 'reports a return type that unions in null',
        code: at('export const find = (id: string): { name: string } | null => null;'),
        errors: [{ message: /Return type includes `null`/u }],
      },
      {
        name: 'reports a return type that unions in undefined',
        code: at('export const find = (id: string): string | undefined => undefined;'),
        errors: [{ message: /Return type includes `undefined`/u }],
      },
      {
        name: 'reports a return type that carries both null and undefined once',
        code: at('export function find(id: string): string | null | undefined {\n  return undefined;\n}'),
        errors: 1,
      },
      {
        name: 'reports a parameter that accepts null',
        code: at('export const save = (value: string | null) => value;'),
        errors: [{ message: /Parameter accepts `null`/u }],
      },
      {
        name: 'reports a method signature',
        code: at('export interface Repo {\n  find(id: string): string | null;\n}'),
        errors: [{ message: /Return type includes `null`/u }],
      },
    ],
  });
});
