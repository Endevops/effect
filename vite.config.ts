import { effectNative, recommended as effectRecommended, strict as effectStrict, style } from '@effect/tsgo/oxlint-presets';
import { defineConfig } from 'vite-plus';

const effectPresets = [effectRecommended, effectStrict, style, effectNative];

export default defineConfig({
  fmt: {
    arrowParens: 'avoid',
    bracketSameLine: true,
    bracketSpacing: true,
    htmlWhitespaceSensitivity: 'css',
    ignorePatterns: [
      'packages/effect-flowin/vendor/**',
      'packages/effect-flowin/src/services/**',
      'packages/effect-iban/registry/**',
      // Oracle files state laws against independent models in plain arithmetic; production style rules do not apply.
      '**/*.oracle.property.test.ts',
      '**/CHANGELOG.md',
      // Nx rewrites nx.json (expanded JSON) whenever it runs; its formatting is Nx's.
      'nx.json',
    ],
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
      // Oracle files state laws against independent models in plain arithmetic; production style rules do not apply.
      '**/*.oracle.property.test.ts',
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
      // The rule tests assert through RuleTester cases, which expect-expect cannot see into.
      { files: ['**/test/**/*.spec.ts'], rules: { 'vitest/expect-expect': 'off' } },
      // `@effect/vitest` is marked unstable, and the specs assert on the sync schema API on purpose.
      {
        files: ['**/*.spec.ts'],
        rules: {
          'effecttsgo/node-builtin-import': 'off',
          'effecttsgo/strict-effect-provide': 'off',
          'effecttsgo/unstable-api-usage': 'off',
          'effecttsgo/yield-in-call-argument': 'off',
          'typescript/consistent-type-assertions': 'off',
          'typescript/no-non-null-assertion': 'off',
        },
      },
      {
        files: ['packages/oxlint-config/**/*.ts'],
        // The rule package cannot depend on `effect`: oxlint loads it from the workspace root.
        rules: {
          'effecttsgo/global-json': 'off',
          'effecttsgo/missing-pipeable-signature': 'off',
          'effecttsgo/node-builtin-import': 'off',
          'effecttsgo/prefer-effect-array': 'off',
          'effecttsgo/prefer-effect-record': 'off',
          'effecttsgo/prefer-effect-string': 'off',
        },
      },
      // Flowin specs may reach for Node built-ins to compare against the Effect layer.
      { files: ['packages/effect-flowin/src/**/*.spec.ts'], rules: { 'effecttsgo/node-builtin-import': 'off' } },
      // effect-iban is built on Effect's unstable modules (CLI, FileSystem) on purpose.
      { files: ['packages/effect-iban/src/**/*.ts'], rules: { 'effecttsgo/unstable-api-usage': 'off' } },
      // peppol-schema was imported with its own lint posture (the @effect/tsgo presets at
      // warn level, no endevops plugin rules). Adopting the workspace plugin rules there is
      // a separate migration; until then these overrides keep its standalone ruleset, plus
      // its barrel-import ban, in force under the root config.
      {
        files: ['packages/peppol-schema/src/**/*.ts'],
        rules: {
          'effecttsgo/async-function': 'off',
          'effecttsgo/global-console': 'off',
          'effecttsgo/global-date': 'warn',
          'effecttsgo/global-fetch': 'warn',
          'effecttsgo/global-json': 'warn',
          'effecttsgo/instance-of-schema': 'off',
          'effecttsgo/missed-pipeable-opportunity': 'warn',
          'effecttsgo/missing-pipeable-signature': 'warn',
          'effecttsgo/new-schema-class': 'warn',
          'effecttsgo/node-builtin-import': 'warn',
          'effecttsgo/prefer-schema-over-json': 'warn',
          'effecttsgo/prefer-schema-type-property': 'warn',
          'effecttsgo/strict-boolean-expressions': 'warn',
          'endevops/effect-namespace-import': 'off',
          'endevops/module-doc-comment': 'off',
          'endevops/no-em-dash-copy': 'off',
          'endevops/no-inline-schema-compile': 'off',
          'endevops/no-reexport-imported': 'off',
          'endevops/no-tacit-effect-combinator': 'off',
          'endevops/no-tag-assertion': 'off',
          'endevops/no-test-in-loop': 'off',
          'endevops/no-test-timeout-or-unreasoned-skip': 'off',
          'endevops/no-unnecessary-helper': 'off',
          'endevops/prefer-effect-pipe': 'off',
          'endevops/prefer-option': 'off',
          'endevops/require-suppression-reason': 'off',
          'no-console': 'off',
          'no-restricted-imports': [
            'error',
            { allowTypeImports: false, name: '#/index', message: 'Please import the specific file instead of the application module export' },
            { allowTypeImports: false, name: '#/schemas', message: 'Please import the specific file instead of the application module export' },
            {
              allowTypeImports: false,
              name: '#/schemas/values',
              message: 'Please import the specific file instead of the application module export',
            },
            { allowTypeImports: false, name: '#/schemas/utils', message: 'Please import the specific file instead of the application module export' },
            { allowTypeImports: false, name: '#/values', message: 'Please import the specific file instead of the application module export' },
            {
              allowTypeImports: false,
              name: '#/peppol-validations',
              message: 'Please import the specific file instead of the application module export',
            },
            { allowTypeImports: false, name: '#/constants', message: 'Please import the specific file instead of the application module export' },
            { allowTypeImports: false, name: '#/schematron', message: 'Please import the specific file instead of the application module export' },
            { allowTypeImports: false, name: '#/effect', message: 'Please import the specific file instead of the application module export' },
          ],
          'object-shorthand': 'warn',
          'sort-keys': ['warn', 'asc', { minKeys: 5, natural: true }],
          'typescript/consistent-type-assertions': 'off',
          'typescript/no-meaningless-void-operator': 'warn',
          'typescript/no-non-null-assertion': 'warn',
          'unicorn/no-abusive-eslint-disable': 'off',
          'unicorn/no-hex-escape': 'off',
          'unicorn/numeric-separators-style': 'off',
          'unicorn/prefer-number-properties': 'off',
          'unicorn/prefer-string-replace-all': 'off',
          'unicorn/prefer-string-slice': 'off',
          'unicorn/text-encoding-identifier-case': 'off',
        },
      },
      { files: ['packages/peppol-schema/src/**/{effect,schemas,decoders}/**/*.ts'], excludeFiles: ['**/*.spec.ts'], rules: { 'sort-keys': 'off' } },
      // Peppol's internal barrels are re-export surfaces (the validations subpath entry and the schema
      // value/util groupings); internal code is barred from importing them by the no-restricted-imports
      // rule above, so the barrel rule has nothing left to protect there.
      {
        files: [
          'packages/peppol-schema/src/peppol-validations/index.ts',
          'packages/peppol-schema/src/schemas/utils/index.ts',
          'packages/peppol-schema/src/schemas/values/index.ts',
        ],
        rules: { 'oxc/no-barrel-file': 'off' },
      },
      // `Schematron.layer` is documented public API (the package README pipes it into Effect.provide);
      // moving it to a module-level export would break consumers for a tree-shaking concern that the
      // packed single-file entry already sidesteps.
      { files: ['packages/peppol-schema/src/schematron/schematron.ts'], rules: { 'effecttsgo/no-static-layer-on-service': 'off' } },
      // The Java-comparison integration suite is `describe.todo` and needs a testcontainer; its one
      // fetch targets that local container, so HttpClient would only dress up dead code.
      { files: ['packages/peppol-schema/src/schematron/run-all-rules.int.spec.ts'], rules: { 'effecttsgo/global-fetch': 'off' } },
      {
        files: ['packages/peppol-schema/{scripts,test}/**/*.ts', 'packages/peppol-schema/src/**/*.spec.ts'],
        rules: {
          'effecttsgo/async-function': 'off',
          'effecttsgo/global-console': 'off',
          'effecttsgo/missing-pipeable-signature': 'warn',
          'effecttsgo/new-schema-class': 'warn',
          'effecttsgo/node-builtin-import': 'off',
          'effecttsgo/strict-boolean-expressions': 'warn',
          'effecttsgo/yield-in-call-argument': 'off',
          'endevops/effect-namespace-import': 'off',
          'endevops/module-doc-comment': 'off',
          'endevops/no-em-dash-copy': 'off',
          'endevops/no-inline-schema-compile': 'off',
          'endevops/no-test-in-loop': 'off',
          'endevops/no-test-timeout-or-unreasoned-skip': 'off',
          'endevops/require-suppression-reason': 'off',
          'no-console': 'off',
          'object-shorthand': 'warn',
          'typescript/consistent-type-assertions': 'off',
          'typescript/no-explicit-any': 'off',
          'typescript/no-non-null-assertion': 'warn',
          'unicorn/no-abusive-eslint-disable': 'off',
          'unicorn/no-hex-escape': 'off',
          'unicorn/numeric-separators-style': 'off',
          'unicorn/text-encoding-identifier-case': 'off',
        },
      },
      // Schema factories take their schema/config first with an optional trailing argument, so a
      // pipeable form would invert config and data and cannot be told apart by arity at runtime
      // (`decoding` is the test-side mirror of `TestSchema.Asserts`). This block must follow the
      // peppol test block above, which turns the rule back on for test files.
      {
        files: ['packages/peppol-schema/src/schemas/values/process-from-document-type-schema.ts', 'packages/peppol-schema/test/schema-asserts.ts'],
        rules: { 'effecttsgo/missing-pipeable-signature': 'off' },
      },
      {
        files: ['packages/peppol-schema/src/values/**/*.ts'],
        rules: { 'sort-vars': 'error', 'sort-keys': ['error', 'asc', { allowLineSeparatedGroups: false, natural: true }] },
      },
    ],
    plugins: ['oxc', 'typescript', 'unicorn', 'import', 'vitest', 'node', 'promise'],
    rules: {
      'arrow-body-style': ['error', 'as-needed', { requireReturnForObjectLiteral: false }],
      'effecttsgo/abort-controller-in-effect': 'error',
      'effecttsgo/any-unknown-in-error-context': 'warn',
      'effecttsgo/async-function': 'error',
      'effecttsgo/catch-to-or-else-succeed': 'warn',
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
      'effecttsgo/leaking-requirements': 'error',
      'effecttsgo/missed-pipeable-opportunity': 'error',
      'effecttsgo/missing-pipeable-signature': 'error',
      'effecttsgo/new-promise': 'error',
      'effecttsgo/new-schema-class': 'error',
      'effecttsgo/node-builtin-import': 'error',
      'effecttsgo/prefer-effect-array': 'error',
      'effecttsgo/prefer-effect-record': 'error',
      'effecttsgo/prefer-effect-string': 'error',
      'effecttsgo/prefer-schema-over-json': 'error',
      'effecttsgo/prefer-schema-type-property': 'error',
      'effecttsgo/process-env': 'error',
      'effecttsgo/process-env-in-effect': 'error',
      'effecttsgo/promise-all-in-effect': 'error',
      'effecttsgo/promise-race-in-effect': 'error',
      'effecttsgo/provide-merge-all-to-array': 'error',
      'effecttsgo/redundant-schema-tag-identifier': 'allow', // NOTE: this rule is allowed for now to reduce noise
      'effecttsgo/schema-sync': 'error',
      'effecttsgo/strict-boolean-expressions': 'error',
      'effecttsgo/strict-effect-provide': 'error',
      'effecttsgo/unnecessary-effect-gen': 'error',
      'effecttsgo/unnecessary-fail-yieldable-error': 'error',
      'effecttsgo/unsafe-effect-type-assertion': 'error',
      'effecttsgo/unstable-api-usage': 'off',
      'effecttsgo/yield-in-call-argument': 'error',
      'endevops/effect-namespace-import': 'error',
      'endevops/module-doc-comment': 'error',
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
      'import/consistent-type-specifier-style': 'error',
      'import/extensions': ['allow', { checkTypeImports: true, js: 'never', ts: 'never', tsx: 'never' }],
      'import/newline-after-import': 'warn',
      'import/no-relative-parent-imports': 'error',
      'import/unambiguous': 'warn',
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
      'typescript/adjacent-overload-signatures': 'error',
      'typescript/array-type': ['error', { default: 'generic', readonly: 'generic' }],
      'typescript/consistent-type-assertions': [
        'error',
        { arrayLiteralTypeAssertions: 'never', assertionStyle: 'never', objectLiteralTypeAssertions: 'never' },
      ],
      'typescript/consistent-type-exports': 'error',
      'typescript/consistent-type-imports': ['error', { fixStyle: 'separate-type-imports', disallowTypeAnnotations: false }],
      'typescript/no-base-to-string': 'error',
      'typescript/no-duplicate-type-constituents': 'allow',
      'typescript/no-explicit-any': 'error',
      'typescript/no-misused-spread': 'off',
      'typescript/no-non-null-assertion': 'error',
      'typescript/no-unnecessary-boolean-literal-compare': 'warn',
      'typescript/no-unnecessary-template-expression': 'warn',
      'typescript/no-unnecessary-type-arguments': 'warn',
      'typescript/no-unnecessary-type-constraint': 'warn',
      'typescript/no-unnecessary-type-conversion': 'warn',
      'typescript/no-useless-default-assignment': 'error',
      'typescript/prefer-nullish-coalescing': 'off',
      'typescript/restrict-template-expressions': ['warn', { allowNever: true }],
      'typescript/use-unknown-in-catch-callback-variable': 'error',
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
      'vite-plus/prefer-vite-plus-imports': 'error',
      'vitest/no-conditional-expect': 'off',
      'vitest/no-standalone-expect': 'off',
      'vitest/require-to-throw-message': 'off',
      yoda: 'warn',
    },
  },
  pack: { workspace: ['packages/*'] },
  run: { cache: { scripts: true } },
  staged: {
    '*.{js,ts,cjs,mjs,d.cts,d.mts,jsx,tsx}': [
      'effect-tsgo --tsrs-lint vp check --fix',
      // "sh -c 'exec fallow --changed-since HEAD --type-aware --fail-on-findings'",
    ],
  },
  test: {
    coverage: {
      exclude: [
        '**/*.spec.ts',
        '**/test/**',
        'packages/effect-flowin/src/services/**',
        // Peppol's generated code lists (thousands of entries) are data, not logic.
        'packages/peppol-schema/src/values/**',
      ],
    },
    exclude: ['packages/effect-flowin/vendor/**'],
    // `--changed` selects tests through the import graph only, so files the
    // tests read at runtime — fixtures, the SWIFT registry text, Flowin's
    // codegen inputs — or execute as built artifacts must rerun everything.
    // The first three patterns are Vitest's defaults, repeated because
    // setting the option replaces them.
    forceRerunTriggers: [
      '**/__snapshots__/**',
      '**/fixtures/**',
      '**/package.json',
      '**/pnpm-lock.yaml',
      '**/pnpm-workspace.yaml',
      '**/src/cli.ts',
      '**/tsconfig*.json',
      '**/vite.config.*',
      '**/vitest*.config.*',
      '**/vitest.workspace.*',
      '.node-version',
      'mise.toml',
      'packages/effect-flowin/patches/**',
      'packages/effect-flowin/scripts/**',
      'packages/effect-flowin/spec/**',
      'packages/effect-iban/registry/**',
      'packages/effect-iban/src/data/countrySpecs.ts',
    ],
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
          include: ['packages/effect-coda/src/**/*.{spec,test}.ts'],
          name: '@endevops/effect-coda',
        },
      },
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          include: ['packages/effect-flowin/src/**/*.{spec,test}.ts'],
          name: '@endevops/effect-flowin',
        },
      },
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          include: ['packages/effect-xml-codec/src/**/*.{spec,test}.ts'],
          name: '@endevops/effect-xml-codec',
        },
      },
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          include: ['packages/effect-iban/src/**/*.{spec,test}.ts'],
          name: '@endevops/effect-iban',
        },
      },
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          include: ['packages/effect-vcard/src/**/*.{spec,test}.ts'],
          name: '@endevops/effect-vcard',
        },
      },
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          include: ['packages/oxlint-config/test/**/*.{spec,test}.ts'],
          name: '@endevops/oxlint-config',
        },
      },
      {
        test: {
          exclude: ['**/node_modules/**', '**/vendor/**', '**/dist/**'],
          // Peppol's integration specs (schematron suites over fixture corpora)
          // keep the wider budgets they ran with standalone.
          hookTimeout: 10_000,
          include: ['packages/peppol-schema/src/**/*.{spec,test}.ts'],
          name: '@endevops/peppol-schema',
          setupFiles: ['packages/peppol-schema/test/custom-matchers.ts'],
          testTimeout: 30_000,
        },
      },
    ],
    server: { deps: { inline: ['@effect/vitest'] } },
  },
});
