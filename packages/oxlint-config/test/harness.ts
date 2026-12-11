import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// oxlint is only a transitive dependency (via vite-plus), so resolve its bin
// through vite-plus rather than hardcoding a path.
const vitePlusRequire = createRequire(createRequire(import.meta.url).resolve('vite-plus/package.json'));
const oxlintBin = join(dirname(vitePlusRequire.resolve('oxlint/package.json')), 'bin', 'oxlint');
const pluginPath = join(import.meta.dirname, '..', 'src', 'plugin.ts');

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
 * @param fix - Whether to rewrite the fixture with oxlint's fixes.
 *
 * @returns The fixture after the run, oxlint's output, and its exit status.
 */
export const lint = (name: string, source: string, fix = false) => {
  const fixtureDir = mkdtempSync(join(tmpdir(), 'oxlint-endevops-'));
  try {
    const configPath = join(fixtureDir, '.oxlintrc.json');
    const filePath = join(fixtureDir, 'fixture.ts');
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
