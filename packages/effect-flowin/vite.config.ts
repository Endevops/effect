import { defineConfig } from 'vite-plus';

// Package-level build settings. Lint and format live in the workspace root
// `vite.config.ts`; `vp pack` reads this file for the package it builds.
export default defineConfig({
  pack: {
    attw: true,
    define: { 'import.meta.env.DEV': 'undefined' },
    // The CLI entry imports `node:url`; the pack platform is neutral, so declare builtins external instead of warning as unresolved.
    deps: { neverBundle: [/^node:/] },
    dts: { generator: 'tsrs', sourcemap: true },
    entry: { cli: './src/cli.ts', index: './src/index.ts' },
    exports: { bin: { 'effect-flowin': './src/cli.ts' }, devExports: 'development', exclude: ['cli'], packageJson: true },
    fixedExtension: true,
    outputOptions: { comments: { annotation: true, jsdoc: false, legal: true } },
    platform: 'neutral',
    publint: true,
    sourcemap: true,
    unbundle: true,
  },
  // Running this package's tests from its own directory must not collect the
  // vendored distilled submodule, which has its own suites.
  test: { exclude: ['**/node_modules/**', '**/dist/**', 'vendor/**'] },
});
