import { effectNative, recommended as effectRecommended, strict as effectStrict, style } from '@effect/tsgo/oxlint-presets';
import { defineConfig } from 'vite-plus';

import { workspaceRules } from './lint-rules.ts';

const effectPresets = [effectRecommended, effectStrict, style, effectNative];

// Workspace-root toolchain configuration.
//
// Oxlint and Oxfmt are configured here and only here. `vp lint`, `vp fmt`, and
// `vp check` read this root file even when invoked from a package directory,
// and Oxlint/Oxfmt ignore nested configs in Vite+ mode, so a package cannot
// drift from it. Package-level `vite.config.ts` files are for per-package
// concerns only (currently just `pack`); anything a second package would also
// need belongs here, as a `lint.overrides` or `fmt.overrides` entry keyed on
// the workspace glob `packages/<name>/**`.
export default defineConfig({
  fmt: {
    arrowParens: 'avoid',
    bracketSameLine: true,
    bracketSpacing: true,
    htmlWhitespaceSensitivity: 'css',
    // effect-flowin vendors the distilled codegen as a submodule and generates `src/services`; neither follows this repo's formatting.
    // effect-iban's `registry/registry.txt` is the ISO-8859-1 SWIFT file: not formattable text.
    ignorePatterns: ['packages/effect-flowin/vendor/**', 'packages/effect-flowin/src/services/**', 'packages/effect-iban/registry/**'],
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
    extends: effectPresets,
    ignorePatterns: [
      '**/dist',
      '**/node_modules',
      '**/coverage',
      'packages/effect-flowin/vendor/**',
      'packages/effect-flowin/src/services/**',
      // Flowin's codegen scripts drive the vendored pipeline and are not published.
      'packages/effect-flowin/scripts/**',
      // The Oxlint plugin rules are vendored from Invoicify's plugin; they are not
      // Effect code, so the Effect-native rules do not apply to their sources.
      'packages/oxlint-config/src/rules/**',
    ],
    jsPlugins: [
      { name: 'endevops', specifier: '@endevops/oxlint-config/plugin' },
      { name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' },
    ],
    options: { reportUnusedDisableDirectives: 'warn', typeAware: true },
    overrides: [
      { files: ['**/vite.config.ts'], rules: { 'sort-keys': ['error', 'asc', { minKeys: 5, natural: true, caseSensitive: true }] } },
      // The release scripts are plain Node and must not import Effect, so the rules that ask for an
      // Effect API over a native one do not apply to them.
      {
        files: ['scripts/**/*.{mjs,js,ts,mts}', '**/scripts/**/*.ts', '*.mjs'],
        rules: { 'effecttsgo/global-json': 'off', 'effecttsgo/node-builtin-import': 'off', 'effecttsgo/prefer-effect-string': 'off' },
      },
      // Package entry points are intentional barrels: they are the public surface, and
      // callers are meant to import from them rather than from each module.
      { files: ['packages/*/src/index.ts'], rules: { 'oxc/no-barrel-file': 'off' } },
      // Vitest 5's bench fixtures are async by contract (`bench.compare` returns a promise), so the
      // Effect-native replacement does not apply to benchmark bodies.
      { files: ['**/*.bench.ts'], rules: { 'effecttsgo/async-function': 'off', 'vitest/expect-expect': 'off' } },
      // `@effect/vitest` is marked unstable, and the specs assert on the sync schema API on purpose.
      {
        files: ['**/*.spec.ts'],
        rules: {
          'effecttsgo/node-builtin-import': 'off',
          'effecttsgo/strict-effect-provide': 'off',
          'effecttsgo/unstable-api-usage': 'off',
          'effecttsgo/yield-in-call-argument': 'off',
        },
      },
      // effect-flowin ships a strict, Effect-native surface and holds every effecttsgo rule at error.
      {
        files: ['packages/effect-flowin/src/**/*.ts'],
        rules: {
          'effecttsgo/abort-controller-in-effect': 'error',
          'effecttsgo/async-function': 'error',
          'effecttsgo/crypto-random-uuid': 'error',
          'effecttsgo/crypto-random-uuid-in-effect': 'error',
          'effecttsgo/extends-native-error': 'error',
          'effecttsgo/global-console': 'error',
          'effecttsgo/global-console-in-effect': 'error',
          'effecttsgo/global-date': 'error',
          'effecttsgo/global-date-in-effect': 'error',
          'effecttsgo/global-fetch': 'error',
          'effecttsgo/global-fetch-in-effect': 'error',
          'effecttsgo/global-json': 'error',
          'effecttsgo/global-json-in-effect': 'error',
          'effecttsgo/global-random': 'error',
          'effecttsgo/global-random-in-effect': 'error',
          'effecttsgo/global-timers': 'error',
          'effecttsgo/global-timers-in-effect': 'error',
          'effecttsgo/instance-of-schema': 'error',
          'effecttsgo/new-promise': 'error',
          'effecttsgo/node-builtin-import': 'error',
          'effecttsgo/prefer-effect-array': 'error',
          'effecttsgo/prefer-effect-record': 'error',
          'effecttsgo/prefer-effect-string': 'error',
          'effecttsgo/process-env': 'error',
          'effecttsgo/process-env-in-effect': 'error',
          'effecttsgo/promise-all-in-effect': 'error',
          'effecttsgo/promise-race-in-effect': 'error',
          'effecttsgo/schema-sync': 'error',
          // The SDK targets Effect's unstable HTTP, jose and crypto modules on purpose.
          'effecttsgo/unstable-api-usage': 'off',
        },
      },
      // Flowin specs may reach for Node built-ins to compare against the Effect layer.
      { files: ['packages/effect-flowin/src/**/*.spec.ts'], rules: { 'effecttsgo/node-builtin-import': 'off' } },
      // effect-iban is built on Effect's unstable modules (CLI, FileSystem) on purpose.
      { files: ['packages/effect-iban/src/**/*.ts'], rules: { 'effecttsgo/unstable-api-usage': 'off' } },
      // The CLI is the application entry point: it provides the Node layer exactly once.
      { files: ['packages/effect-iban/src/cli.ts'], rules: { 'effecttsgo/strict-effect-provide': 'off' } },
    ],
    plugins: ['oxc', 'typescript', 'unicorn', 'import', 'vitest', 'node', 'promise'],
    rules: {
      ...workspaceRules,
      'arrow-body-style': ['error', 'as-needed', { requireReturnForObjectLiteral: false }],
      'effecttsgo/any-unknown-in-error-context': 'warn',
      'effecttsgo/async-function': 'off',
      'effecttsgo/catch-to-or-else-succeed': 'warn',
      'effecttsgo/crypto-random-uuid': 'off',
      'effecttsgo/crypto-random-uuid-in-effect': 'warn',
      'effecttsgo/extends-native-error': 'warn',
      'effecttsgo/global-console': 'off',
      'effecttsgo/global-console-in-effect': 'warn',
      'effecttsgo/global-date': 'off',
      'effecttsgo/global-date-in-effect': 'warn',
      'effecttsgo/global-fetch': 'off',
      'effecttsgo/global-fetch-in-effect': 'warn',
      'effecttsgo/global-random': 'off',
      'effecttsgo/global-random-in-effect': 'warn',
      'effecttsgo/global-timers': 'off',
      'effecttsgo/global-timers-in-effect': 'warn',
      'effecttsgo/instance-of-schema': 'off',
      'effecttsgo/leaking-requirements': 'error',
      'effecttsgo/new-promise': 'off',
      'effecttsgo/node-builtin-import': 'warn',
      'effecttsgo/prefer-schema-over-json': 'warn',
      'effecttsgo/process-env': 'off',
      'effecttsgo/process-env-in-effect': 'warn',
      'effecttsgo/redundant-schema-tag-identifier': 'allow', // NOTE: this rule is allowed for now to reduce noise
      'effecttsgo/unnecessary-fail-yieldable-error': 'warn',
      'effecttsgo/unsafe-effect-type-assertion': 'warn',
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
  run: { cache: { scripts: true } },
  staged: {
    '*': 'effect-tsgo --tsrs-lint vp check --fix',
    '*.{js,ts,cjs,mjs,d.cts,d.mts,jsx,tsx}': ["sh -c 'exec fallow --changed-since HEAD --type-aware --fail-on-issues'"],
  },
  test: {
    coverage: { exclude: ['**/*.spec.ts', '**/test/**'] },
    exclude: ['packages/effect-flowin/vendor/**'],
    fsModuleCache: true,
    isolate: false,
    // One Vitest project per package, each collecting only its own specs.
    // Scoping every project to its package directory keeps the vendored
    // `vendor/distilled` submodule and the workspace symlinks under other
    // packages' `node_modules` out of the run, so a spec cannot be collected
    // twice or inherit a stranger's environment.
    //
    // `packages/benchmarks` is deliberately not a project: it holds `*.bench.ts`
    // files only, which `vp test` must skip and `pnpm bench` runs.
    projects: [
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          include: ['packages/effect-coda/src/**/*.spec.ts'],
          name: 'effect-coda',
        },
      },
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          include: ['packages/effect-flowin/src/**/*.spec.ts'],
          name: 'effect-flowin',
        },
      },
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          include: ['packages/effect-xml-codec/src/**/*.spec.ts'],
          name: 'effect-xml-codec',
        },
      },
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          include: ['packages/effect-iban/src/**/*.spec.ts'],
          name: 'effect-iban',
        },
      },
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          include: ['packages/oxlint-config/test/**/*.spec.ts'],
          name: 'oxlint-config',
        },
      },
    ],
    server: { deps: { inline: ['@effect/vitest'] } },
  },
});
