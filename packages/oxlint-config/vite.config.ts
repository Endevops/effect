import { defineConfig } from 'vite-plus';

// Package-level build settings. Lint and format live in the workspace root
// `vite.config.ts`; `vp pack` reads this file for the package it builds.
export default defineConfig({
  pack: {
    attw: true,
    dts: { generator: 'tsrs', sourcemap: true },
    entry: ['src/index.ts', 'src/plugin.ts'],
    exports: { packageJson: true, enabled: true, devExports: 'development' },
    fixedExtension: true,
    platform: 'node',
    publint: true,
    sourcemap: true,
    unbundle: true,
  },
  test: { include: ['test/**/*.spec.ts'] },
});
