/**
 * @description The rules from this package, reported at `error`. Same rules as {@link recommended}; compose it the same way when the project can fail
 * on them.
 */
export const strict = {
  jsPlugins: [{ name: 'endevops', specifier: '@endevops/oxlint-config/plugin' }],
  rules: {
    'endevops/effect-namespace-import': 'error',
    'endevops/module-doc-comment': 'error',
    'endevops/no-em-dash-copy': 'error',
    'endevops/no-inline-schema-compile': 'error',
    'endevops/no-pii-in-effect-annotations': 'error',
    'endevops/no-pii-in-effect-log': 'error',
    'endevops/no-real-time-wait-in-tests': 'error',
    'endevops/no-reexport-imported': 'error',
    'endevops/no-tacit-effect-combinator': 'error',
    'endevops/no-tag-assertion': 'error',
    'endevops/no-test-in-loop': 'error',
    'endevops/no-test-timeout-or-unreasoned-skip': 'error',
    'endevops/no-unnecessary-helper': 'error',
    'endevops/prefer-effect-pipe': 'error',
    'endevops/prefer-option': 'error',
    'endevops/prefer-predicate-is-tagged': 'error',
    'endevops/require-suppression-reason': 'error',
  },
};
