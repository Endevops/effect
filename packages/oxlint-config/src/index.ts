import type { OxlintConfig } from 'oxlint';

import { effectNative, recommended as effectRecommended, strict as effectStrict, style } from '@effect/tsgo/oxlint-presets';

/**
 * @description Shared Oxlint configuration for Endevops Effect packages.
 *
 * Built on `@effect/tsgo`'s presets, plus the TypeScript, import, general and test rules that apply to Effect library code. Invoicify's React,
 * TanStack, Paraglide and analytics rules do not belong to an Effect package and are not part of this preset.
 *
 * Consumers extend the exported config and add their own overrides:
 *
 * ```ts
 * import { endevops } from '@endevops/oxlint-config';
 * import { defineConfig } from 'vite-plus';
 *
 * export default defineConfig({ lint: endevops });
 * ```
 *
 * `recommended` and `strict` are the same rule set at one level throughout, for a consumer that wants every rule reported rather than a curated mix:
 *
 * ```ts
 * import { recommended } from '@endevops/oxlint-config';
 * export default defineConfig({ lint: { extends: [recommended] } });
 * ```
 */
const shared = {
  env: { builtin: true, node: true, vitest: true },
  jsPlugins: [{ name: 'endevops', specifier: '@endevops/oxlint-config/plugin' }],
  options: { typeAware: true },
  plugins: ['oxc', 'typescript', 'unicorn', 'import', 'vitest', 'node', 'promise'],
} satisfies OxlintConfig;

export const endevops: OxlintConfig = {
  ...shared,
  categories: { correctness: 'error' },
  extends: [effectRecommended, effectStrict, style, effectNative],
  rules: {
    // The Effect-native rules, ported from Invoicify's plugin.
    'endevops/no-em-dash-copy': 'error',
    'endevops/no-inline-schema-compile': 'error',
    'endevops/no-pii-in-effect-annotations': 'warn',
    'endevops/no-pii-in-effect-log': 'warn',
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

    // General.
    'arrow-body-style': ['error', 'as-needed', { requireReturnForObjectLiteral: false }],
    'no-console': 'error',
    'no-promise-executor-return': 'error',
    'no-unused-vars': [
      'error',
      {
        argsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
        destructuredArrayIgnorePattern: '^_',
        reportUsedIgnorePattern: false,
        reportVarsOnlyUsedAsTypes: true,
        varsIgnorePattern: '^_',
      },
    ],
    'object-shorthand': 'error',
    'oxc/no-accumulating-spread': 'error',
    'oxc/no-barrel-file': 'warn',
    'prefer-arrow-callback': 'error',
    'prefer-const': 'error',
    'prefer-template': 'warn',
    'preserve-caught-error': 'error',
    'require-yield': 'off',
    yoda: 'warn',

    // Imports.
    'import/consistent-type-specifier-style': 'error',
    'import/extensions': ['allow', { checkTypeImports: true, js: 'never', ts: 'never', tsx: 'never' }],
    'import/newline-after-import': 'warn',
    'import/no-relative-parent-imports': 'error',
    'import/unambiguous': 'warn',

    // TypeScript.
    'typescript/adjacent-overload-signatures': 'error',
    'typescript/array-type': ['error', { default: 'generic', readonly: 'generic' }],
    'typescript/consistent-type-exports': 'error',
    'typescript/consistent-type-imports': ['error', { fixStyle: 'separate-type-imports', disallowTypeAnnotations: false }],
    'typescript/no-base-to-string': 'error',
    'typescript/no-duplicate-type-constituents': 'allow',
    'typescript/no-explicit-any': 'error',
    'typescript/no-misused-spread': 'off',
    'typescript/no-unnecessary-boolean-literal-compare': 'warn',
    'typescript/no-unnecessary-template-expression': 'warn',
    'typescript/no-unnecessary-type-arguments': 'warn',
    'typescript/no-unnecessary-type-constraint': 'warn',
    'typescript/no-unnecessary-type-conversion': 'warn',
    'typescript/no-useless-default-assignment': 'error',
    'typescript/prefer-nullish-coalescing': 'off',
    'typescript/restrict-template-expressions': ['warn', { allowNever: true }],
    'typescript/use-unknown-in-catch-callback-variable': 'error',

    // Unicorn.
    'unicorn/catch-error-name': 'off',
    'unicorn/consistent-function-scoping': 'off',
    'unicorn/no-abusive-eslint-disable': 'error',
    'unicorn/no-hex-escape': 'error',
    'unicorn/no-typeof-undefined': 'error',
    'unicorn/numeric-separators-style': 'error',
    'unicorn/prefer-array-index-of': 'error',
    'unicorn/prefer-at': 'error',
    'unicorn/prefer-dom-node-append': 'error',
    'unicorn/prefer-node-protocol': 'error',
    'unicorn/prefer-number-properties': 'error',
    'unicorn/prefer-optional-catch-binding': 'error',
    'unicorn/prefer-single-call': 'error',
    'unicorn/prefer-string-raw': 'off',
    'unicorn/prefer-string-replace-all': 'error',
    'unicorn/prefer-string-slice': 'error',
    'unicorn/prefer-structured-clone': 'error',
    'unicorn/text-encoding-identifier-case': 'error',
  },
};

// Every rule the package knows about: the four `@effect/tsgo` presets plus the
// rules this package configures itself. The shared pieces below reuse this list
// so `recommended` and `strict` cover exactly the same rule set.
const allRules = [
  ...new Set(
    [effectRecommended, effectStrict, style, effectNative]
      .flatMap(preset => Object.keys(preset.rules ?? {}))
      .concat(Object.keys(endevops.rules ?? {}))
  ),
];

const atLevel = (level: 'warn' | 'error'): Record<string, 'warn' | 'error'> => Object.fromEntries(allRules.map(rule => [rule, level]));

/**
 * @description The full rule set reported at `warn`. Every rule is a warning, so a consumer can adopt the config without a failing build.
 */
export const recommended: OxlintConfig = {
  ...shared,
  categories: { correctness: 'warn' },
  extends: [effectRecommended, style, effectNative],
  rules: atLevel('warn'),
};

/**
 * @description The full rule set reported at `error`. Same rules as {@link recommended}, so tightening a project is one word in `extends`.
 */
export const strict: OxlintConfig = {
  ...shared,
  categories: { correctness: 'error' },
  extends: [effectStrict, style, effectNative],
  rules: atLevel('error'),
};
