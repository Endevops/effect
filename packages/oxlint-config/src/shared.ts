import type { OxlintConfig } from 'oxlint';

/**
 * @description The settings the three presets share: the same env, plugin and type-aware options. Pure data, so each preset only declares its own
 * levels.
 */
export const shared = {
  env: { builtin: true, node: true, vitest: true },
  jsPlugins: [{ name: 'endevops', specifier: '@endevops/oxlint-config/plugin' }],
  options: { typeAware: true },
  plugins: ['oxc', 'typescript', 'unicorn', 'import', 'vitest', 'node', 'promise'],
} satisfies OxlintConfig;
