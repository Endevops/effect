/**
 * @description The rules from this package, reported at `warn`. Compose it with the base presets a project already uses:
 *
 * ```ts
 * import { recommended } from '@endevops/oxlint-config';
 * import { recommended as effect } from '@effect/tsgo/oxlint-presets';
 *
 * export default defineConfig({ lint: { extends: [effect, recommended] } });
 * ```
 */
export const recommended = {
  jsPlugins: [{ name: 'endevops', specifier: '@endevops/oxlint-config/plugin' }],
  rules: {
    'endevops/effect-namespace-import': 'warn',
    'endevops/module-doc-comment': 'warn',
    'endevops/no-em-dash-copy': 'warn',
    'endevops/no-inline-schema-compile': 'warn',
    'endevops/no-pii-in-effect-annotations': 'warn',
    'endevops/no-pii-in-effect-log': 'warn',
    'endevops/no-real-time-wait-in-tests': 'warn',
    'endevops/no-reexport-imported': 'warn',
    'endevops/no-tacit-effect-combinator': 'warn',
    'endevops/no-tag-assertion': 'warn',
    'endevops/no-test-in-loop': 'warn',
    'endevops/no-test-timeout-or-unreasoned-skip': 'warn',
    'endevops/no-unnecessary-helper': 'warn',
    'endevops/prefer-effect-pipe': 'warn',
    'endevops/prefer-option': 'warn',
    'endevops/prefer-predicate-is-tagged': 'warn',
    'endevops/require-suppression-reason': 'warn',
  },
};
