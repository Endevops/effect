import plugin from '@endevops/oxlint-config/plugin';
import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vite-plus/test';

// `RuleTester` runs each case as its own `describe`/`it`, so hand it the real
// Vitest functions: every valid/invalid case becomes a named test of its own.
RuleTester.describe = describe;
RuleTester.it = it;

// Cases without a `filename` parse as TypeScript (`file.ts`); a case that
// names its fixture by extension (`.test.ts`, `.tsx`) is parsed from that.
const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });

const ruleFor = (name: string) => {
  const rule = plugin.rules[name];
  if (rule === undefined) throw new Error(`Unknown endevops rule "${name}"`);
  return rule;
};

/**
 * @description Run one `endevops` rule over its valid and invalid cases, in process.
 *
 * @param name - The rule name without its namespace.
 * @param tests - The `RuleTester` cases: valid sources, and invalid sources with the expected reports (and fixes, for fixable rules).
 */
export const runRule = (name: string, tests: RuleTester.TestCases): void => {
  ruleTester.run(name, ruleFor(name), tests);
};
