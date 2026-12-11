import { recommended, strict } from '@endevops/oxlint-config';
import plugin from '@endevops/oxlint-config/plugin';
import { describe, expect, it } from 'vite-plus/test';

import { lintWith } from './harness.ts';

const pluginRules = Object.keys(plugin.rules).map(rule => `endevops/${rule}`);

const violation = "export const isTagged = (value: { _tag: string }) => value._tag === 'A';";
// `typeAware` needs the tsrs binary that only `vp lint` provides, and this test
// exercises the exported presets rather than the type-aware layer.
const extendsConfig = (config: 'recommended' | 'strict') =>
  `import { ${config} } from '@endevops/oxlint-config';\nexport default { lint: { extends: [${config}], options: { typeAware: false } } };\n`;

describe('config presets', () => {
  it('recommended reports this package’s rules as warnings', () => {
    expect(Object.keys(recommended.rules).toSorted()).toEqual(pluginRules.toSorted());
    for (const level of Object.values(recommended.rules)) expect(level).toBe('warn');
  });

  it('strict reports this package’s rules as errors', () => {
    expect(Object.keys(strict.rules).toSorted()).toEqual(pluginRules.toSorted());
    for (const level of Object.values(strict.rules)) expect(level).toBe('error');
  });

  it('configures only rules from this package', () => {
    for (const rule of [...Object.keys(recommended.rules), ...Object.keys(strict.rules)]) {
      expect(rule.startsWith('endevops/')).toBe(true);
    }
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
