import plugin from '@endevops/oxlint-config/plugin';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { RuleTester } from 'oxlint/plugins-dev';
import { expect } from 'vite-plus/test';

// oxlint is only a transitive dependency (via vite-plus), so resolve its bin
// through vite-plus rather than hardcoding a path.
const vitePlusRequire = createRequire(createRequire(import.meta.url).resolve('vite-plus/package.json'));
const oxlintBin = join(dirname(vitePlusRequire.resolve('oxlint/package.json')), 'bin', 'oxlint');
const pluginPath = join(import.meta.dirname, '..', 'src', 'plugin.ts');

// Oxlint prints a custom rule as `endevops(rule-name)`, so match on that form.
const reported = (name: string) => `endevops(${name})`;

/**
 * @description Run oxlint with a TypeScript config file, so a test can exercise the presets through `extends` exactly as a consumer would.
 *
 * @param configSource - The `oxlint.config.ts` contents.
 * @param source - The TypeScript source to lint.
 *
 * @returns Oxlint's output and exit status.
 */
export const lintWith = (configSource: string, source: string) => {
  // Inside the package so `@endevops/oxlint-config` resolves through the workspace.
  const fixtureDir = mkdtempSync(join(import.meta.dirname, '.tmp-'));
  try {
    const configPath = join(fixtureDir, 'oxlint.config.ts');
    const filePath = join(fixtureDir, 'fixture.ts');
    writeFileSync(configPath, configSource);
    writeFileSync(filePath, source);

    const { status, stdout, stderr } = spawnSync(process.execPath, [oxlintBin, '--config', configPath, '-f', 'agent', filePath], {
      cwd: import.meta.dirname,
      encoding: 'utf8',
    });
    return { output: `${stdout}${stderr}`, status };
  } finally {
    rmSync(fixtureDir, { force: true, recursive: true });
  }
};

/**
 * @description Run one `endevops` rule over a fixture and report what oxlint said.
 *
 * @param name - The rule name without its namespace.
 * @param source - The TypeScript source to lint.
 * @param filename - The fixture's name, so rules that only run on tests or TSX can be exercised.
 * @param fix - Whether to rewrite the fixture with oxlint's fixes.
 *
 * @returns The fixture after the run, oxlint's output, and its exit status.
 */
export const lint = (name: string, source: string, filename = 'fixture.ts', fix = false) => {
  const fixtureDir = mkdtempSync(join(tmpdir(), 'oxlint-endevops-'));
  try {
    const configPath = join(fixtureDir, '.oxlintrc.json');
    const filePath = join(fixtureDir, filename);
    writeFileSync(configPath, JSON.stringify({ jsPlugins: [{ name: 'endevops', specifier: pluginPath }], rules: { [`endevops/${name}`]: 'error' } }));
    writeFileSync(filePath, source);

    // Oxlint's bin is an extensionless shebang script, so run it through Node.
    const { status, stdout, stderr } = spawnSync(process.execPath, [oxlintBin, ...(fix ? ['--fix'] : []), '--config', configPath, filePath], {
      encoding: 'utf8',
    });
    return { fixed: readFileSync(filePath, 'utf8'), output: `${stdout}${stderr}`, status };
  } finally {
    rmSync(fixtureDir, { force: true, recursive: true });
  }
};

/**
 * @description The rule under test, looked up from the plugin the presets register.
 *
 * @param name - The rule name without its namespace.
 *
 * @returns The rule definition.
 */
const ruleFor = (name: string) => {
  const rule = plugin.rules[name];
  if (rule === undefined) throw new Error(`Unknown endevops rule "${name}"`);
  return rule;
};

// `RuleTester` reports through static `describe`/`it`. Running them inline turns
// each case into a synchronous assertion inside the test that asked for it, and
// keeps rule execution in this process so coverage can see it.
RuleTester.describe = (_text, fn) => fn();
RuleTester.it = (_text, fn) => fn();
RuleTester.itOnly = RuleTester.it;

const runRule = (name: string, tests: RuleTester.TestCases) => new RuleTester().run(`endevops/${name}`, ruleFor(name), tests);

/**
 * @description The reports in oxlint's output, by rule.
 *
 * @param name - The rule name without its namespace.
 * @param output - Oxlint's output for the fixture.
 *
 * @returns How many times the rule reported.
 */
const reportCount = (name: string, output: string): number => output.split(reported(name)).length - 1;

/**
 * @description The fixture after oxlint applied the rule's fixes.
 *
 * @param name - The rule name without its namespace.
 * @param source - The TypeScript source to lint.
 * @param filename - The fixture's name.
 *
 * @returns The fixed source.
 */
const fixedSource = (name: string, source: string, filename: string): string => lint(name, source, filename, true).fixed;

/**
 * @description Whether the rule offers a fix, which `RuleTester` then expects as `output`.
 *
 * @param rule - The rule definition.
 *
 * @returns `true` when the rule is fixable.
 */
const isFixable = (rule: ReturnType<typeof ruleFor>): boolean => rule.meta?.fixable === 'code' || rule.meta?.fixable === 'whitespace';

/**
 * @description The in-process case for a report, so the rule runs inside the coverage collector.
 *
 * @param name - The rule name without its namespace.
 * @param source - The TypeScript source to lint.
 * @param count - The exact number of reports expected.
 * @param filename - The fixture's name.
 *
 * @returns The invalid test case `RuleTester` expects.
 */
const invalidCase = (name: string, source: string, count: number, filename: string) => ({
  code: source,
  errors: count,
  filename,
  // `RuleTester` requires the fixed output whenever the rule advertises a fix.
  ...(isFixable(ruleFor(name)) ? { output: fixedSource(name, source, filename) } : {}),
});

/**
 * @description Assert that a fixture produces no report for the rule.
 *
 * @param name - The rule name without its namespace.
 * @param source - The TypeScript source to lint.
 * @param filename - The fixture's name.
 */
export const expectClean = (name: string, source: string, filename = 'fixture.ts') => {
  const { output, status } = lint(name, source, filename);
  expect(output).not.toContain(reported(name));
  expect(status).toBe(0);
  runRule(name, { invalid: [], valid: [{ code: source, filename }] });
};

/**
 * @description Assert that a fixture reports the rule an exact number of times.
 *
 * @param name - The rule name without its namespace.
 * @param source - The TypeScript source to lint.
 * @param count - The exact number of reports expected.
 * @param filename - The fixture's name.
 */
export const expectReportedCount = (name: string, source: string, count: number, filename = 'fixture.ts') => {
  const { output, status } = lint(name, source, filename);
  expect(status).toBe(1);
  expect(reportCount(name, output)).toBe(count);
  runRule(name, { invalid: [invalidCase(name, source, count, filename)], valid: [] });
};

/**
 * @description Assert that a fixture reports the rule and that the message matches.
 *
 * @param name - The rule name without its namespace.
 * @param source - The TypeScript source to lint.
 * @param expected - A pattern the report must match.
 * @param filename - The fixture's name.
 */
export const expectReported = (name: string, source: string, expected: RegExp, filename = 'fixture.ts') => {
  const { output, status } = lint(name, source, filename);
  expect(status).toBe(1);
  expect(output).toContain(reported(name));
  expect(output).toMatch(expected);
  runRule(name, { invalid: [invalidCase(name, source, reportCount(name, output), filename)], valid: [] });
};

/**
 * @description Assert on the fixture oxlint rewrites.
 *
 * @param name - The rule name without its namespace.
 * @param source - The TypeScript source to lint.
 * @param expected - Text the fixed fixture must contain.
 * @param filename - The fixture's name.
 */
export const expectFixed = (name: string, source: string, expected: string, filename = 'fixture.ts') => {
  const fixed = fixedSource(name, source, filename);
  expect(fixed).toContain(expected);
  // The CLI run above is out of process; repeat the case in process so the fixer
  // contributes to coverage. `RuleTester` requires the output when a rule fixes.
  runRule(name, { invalid: [{ code: source, errors: 1, filename, output: fixed }], valid: [] });
};
