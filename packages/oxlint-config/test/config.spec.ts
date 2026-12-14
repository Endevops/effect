import { recommended, strict } from '@endevops/oxlint-config';
import plugin from '@endevops/oxlint-config/plugin';
import { describe, expect, it } from 'vite-plus/test';

const pluginRules = Object.keys(plugin.rules).map(rule => `endevops/${rule}`);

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
