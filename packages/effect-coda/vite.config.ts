import { defineConfig } from 'vite-plus';

// Package-level build settings. Lint and format live in the workspace root
// `vite.config.ts`; `vp pack` reads this file for the package it builds.
export default defineConfig({
  pack: {
    attw: true,
    dts: { generator: 'tsrs', sourcemap: true },
    exports: { devExports: 'development', packageJson: true },
    fixedExtension: true,
    outputOptions: { comments: { annotation: true, jsdoc: false, legal: true } },
    platform: 'neutral',
    publint: true,
    sourcemap: true,
    unbundle: true,
  },
});
