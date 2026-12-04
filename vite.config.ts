import { effectNative, recommended, strict } from '@effect/tsgo/oxlint-presets';
import { defineConfig } from 'vite-plus';

// Workspace toolchain configuration.
//
// Oxlint and Oxfmt are configured here and only here. `vp lint`, `vp fmt`, and
// `vp check` read the root `lint` and `fmt` blocks even when invoked from a
// package directory, and Oxlint/Oxfmt ignore nested configs in Vite+ mode, so a
// package cannot drift from this file.
export default defineConfig({
  fmt: {
    arrowParens: 'avoid',
    bracketSameLine: true,
    bracketSpacing: true,
    htmlWhitespaceSensitivity: 'css',
    // `vendor/distilled` is an upstream submodule and `src/services` is generated output; neither follows this repo's formatting.
    ignorePatterns: ['vendor/**', 'src/services/**'],
    importOrderCaseSensitive: false,
    jsdoc: {
      capitalizeDescriptions: true,
      commentLineStrategy: 'multiline',
      descriptionTag: true,
      descriptionWithDot: true,
      keepUnparsableExampleIndent: false,
      preferCodeFences: true,
      separateReturnsFromParam: true,
      separateTagGroups: true,
    },
    jsxSingleQuote: true,
    objectWrap: 'collapse',
    printWidth: 150,
    quoteProps: 'as-needed',
    semi: true,
    singleQuote: true,
    sortImports: {
      groups: [
        'side_effect_style',
        'side_effect',
        'type-import',
        ['value-builtin', 'value-external'],
        'type-internal',
        'value-internal',
        ['type-parent', 'type-sibling', 'type-index'],
        ['value-parent', 'value-sibling', 'value-index'],
        'unknown',
      ],
      newlinesBetween: true,
      sortSideEffects: true,
    },
    sortPackageJson: { sortScripts: true },
    tabWidth: 2,
    trailingComma: 'es5',
  },
  lint: {
    categories: { correctness: 'error' },
    env: { browser: true, builtin: true, node: true, vitest: true },
    extends: [recommended, strict, effectNative],
    ignorePatterns: ['**/dist', '**/node_modules', '**/coverage', '**/vendor/**', 'src/services/**'],
    jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
    options: { reportUnusedDisableDirectives: 'warn', typeAware: true },
    overrides: [
      { files: ['vite.config.ts'], rules: { 'sort-keys': ['error', 'asc', { minKeys: 5, natural: true, caseSensitive: true }] } },
      // The client is built on Effect's HTTP client, which still lives in the unstable namespace.
      { files: ['src/**/*.ts'], rules: { 'effecttsgo/unstable-api-usage': 'off' } },
      { files: ['src/**/*.spec.ts'], rules: { 'effecttsgo/node-builtin-import': 'off' } },
      // The generation scripts call the vendored distilled codegen from `vendor/`, which is outside this package.
      { files: ['scripts/**/*.ts'], rules: { 'import/no-relative-parent-imports': 'off', 'typescript/no-explicit-any': 'off' } },
    ],
    plugins: ['oxc', 'typescript', 'unicorn', 'import', 'vitest', 'node', 'promise'],
    rules: {
      'arrow-body-style': ['error', 'as-needed', { requireReturnForObjectLiteral: false }],
      'effecttsgo/prefer-schema-over-json': 'warn',
      'import/consistent-type-specifier-style': 'error',
      'import/newline-after-import': 'warn',
      'import/no-relative-parent-imports': 'error',
      'import/unambiguous': 'warn',
      'typescript/adjacent-overload-signatures': 'error',
      'typescript/array-type': ['error', { default: 'generic', readonly: 'generic' }],
      'typescript/consistent-type-exports': 'error',
      'typescript/consistent-type-imports': ['error', { fixStyle: 'separate-type-imports', disallowTypeAnnotations: false }],
      'typescript/no-explicit-any': 'error',
      'typescript/no-misused-spread': 'off',
      'typescript/no-unnecessary-boolean-literal-compare': 'warn',
      'typescript/no-unnecessary-type-arguments': 'warn',
      'typescript/no-unnecessary-type-constraint': 'warn',
      'typescript/no-unnecessary-type-conversion': 'warn',
      'typescript/prefer-nullish-coalescing': 'off',
      'typescript/restrict-template-expressions': ['warn', { allowNever: true }],
      'vite-plus/prefer-vite-plus-imports': 'error',
      'vitest/no-conditional-expect': 'off',
      'vitest/no-standalone-expect': 'off',
      'vitest/require-to-throw-message': 'off',
      yoda: 'warn',
    },
  },
  pack: {
    define: { 'import.meta.env.DEV': 'undefined' },
    dts: { sourcemap: true },
    exports: { devExports: 'development', packageJson: true },
    platform: 'neutral',
    sourcemap: true,
    unbundle: true,
  },
  run: { cache: { scripts: true } },
  staged: {
    '*': 'vp check --fix',
    '*.{js,ts,cjs,mjs,d.cts,d.mts,jsx,tsx}': ["sh -c 'exec fallow --changed-since HEAD --type-aware --fail-on-issues'"],
  },
  test: {
    coverage: { exclude: ['**/*.spec.ts'] },
    environment: 'node',
    fsModuleCache: true,
    include: ['src/**/*.spec.ts'],
    isolate: false,
    server: { deps: { inline: ['@effect/vitest'] } },
  },
});
