import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
 * @description Assert that a fixture produces no report for the rule and exits cleanly.
 *
 * @param name - The rule name without its namespace.
 * @param source - The TypeScript source to lint.
 * @param filename - The fixture's name.
 */
export const expectClean = (name: string, source: string, filename?: string) => {
  const { output, status } = lint(name, source, filename);
  expect(output).not.toContain(reported(name));
  expect(status).toBe(0);
};

/**
 * @description Assert that a fixture reports the rule and that the message matches.
 *
 * @param name - The rule name without its namespace.
 * @param source - The TypeScript source to lint.
 * @param expected - A pattern the report must match.
 * @param filename - The fixture's name.
 */
export const expectReported = (name: string, source: string, expected: RegExp, filename?: string) => {
  const { output, status } = lint(name, source, filename);
  expect(status).toBe(1);
  expect(output).toContain(reported(name));
  expect(output).toMatch(expected);
};

/**
 * @description Assert on the fixture oxlint rewrote.
 *
 * @param name - The rule name without its namespace.
 * @param source - The TypeScript source to lint.
 * @param expected - Text the fixed fixture must contain.
 * @param filename - The fixture's name.
 */
export const expectFixed = (name: string, source: string, expected: string, filename?: string) => {
  const { fixed } = lint(name, source, filename, true);
  expect(fixed).toContain(expected);
};
