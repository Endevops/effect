import { defineConfig } from 'vite-plus';

// Package-level build settings. Lint and format live in the workspace root
// `vite.config.ts`; `vp pack` reads this file for the package it builds.
export default defineConfig({
  pack: {
    attw: true,
    define: { 'import.meta.env.DEV': 'undefined' },
    dts: { generator: 'tsrs', sourcemap: true },
    entry: './src/index.ts',
    exports: { devExports: 'development', packageJson: true },
    fixedExtension: true,
    outputOptions: { comments: { annotation: true, jsdoc: false, legal: true } },
    platform: 'neutral',
    publint: true,
    sourcemap: true,
    unbundle: true,
  },
});
