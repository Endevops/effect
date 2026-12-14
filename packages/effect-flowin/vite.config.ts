import { defineConfig } from 'vite-plus';

// Package-level build settings. Lint and format live in the workspace root
// `vite.config.ts`; `vp pack` reads this file for the package it builds.
export default defineConfig({
  pack: {
    define: { 'import.meta.env.DEV': 'undefined' },
    dts: { sourcemap: true },
    entry: { index: './src/index.ts', cli: './src/cli.ts' },
    exports: { devExports: 'development', packageJson: true },
    platform: 'neutral',
    sourcemap: true,
    unbundle: true,
  },
  // Running this package's tests from its own directory must not collect the
  // vendored distilled submodule, which has its own suites.
  test: { exclude: ['**/node_modules/**', '**/dist/**', 'vendor/**'] },
});
