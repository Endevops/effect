import { endevops, recommended, strict } from '@endevops/oxlint-config';
import plugin from '@endevops/oxlint-config/plugin';
import { describe, expect, it } from 'vite-plus/test';

import { lintWith } from './harness.ts';

const configured = Object.keys(endevops.rules ?? {});
const pluginRules = Object.keys(plugin.rules).map(rule => `endevops/${rule}`);

const violation = "export const isTagged = (value: { _tag: string }) => value._tag === 'A';";
// `typeAware` needs the tsrs binary that only `vp lint` provides, and this test
// exercises the exported presets rather than the type-aware layer.
const extendsConfig = (config: 'recommended' | 'strict') =>
  `import { ${config} } from '@endevops/oxlint-config';\nexport default { lint: { extends: [${config}], options: { typeAware: false } } };\n`;

describe('config presets', () => {
  it('recommended reports every rule as a warning', () => {
    expect(Object.values(recommended.rules ?? {})).not.toHaveLength(0);
    for (const level of Object.values(recommended.rules ?? {})) expect(level).toBe('warn');
    expect(recommended.categories).toEqual({ correctness: 'warn' });
  });

  it('strict reports every rule as an error', () => {
    expect(Object.values(strict.rules ?? {})).not.toHaveLength(0);
    for (const level of Object.values(strict.rules ?? {})) expect(level).toBe('error');
    expect(strict.categories).toEqual({ correctness: 'error' });
  });

  it('recommended and strict cover the same rules', () => {
    expect(Object.keys(recommended.rules ?? {}).toSorted()).toEqual(Object.keys(strict.rules ?? {}).toSorted());
  });

  it('includes every rule the package configures, at both levels', () => {
    const rules = Object.keys(recommended.rules ?? {});
    expect(rules).toEqual(expect.arrayContaining(configured));
    expect(rules).toEqual(expect.arrayContaining(pluginRules));
  });
});

describe('config presets in extends', () => {
  it('recommended reports a violation at warning level', () => {
    const { output, status } = lintWith(extendsConfig('recommended'), violation);

    expect(status).toBe(0);
    expect(output).toContain('warning endevops(prefer-predicate-is-tagged)');
  });

  it('strict reports the same violation at error level', () => {
    const { output, status } = lintWith(extendsConfig('strict'), violation);

    expect(status).toBe(1);
    expect(output).toContain('error endevops(prefer-predicate-is-tagged)');
  });
});
