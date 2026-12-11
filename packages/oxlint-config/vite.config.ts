import { defineConfig } from 'vite-plus';

// Package-level build settings. Lint and format live in the workspace root
// `vite.config.ts`; `vp pack` reads this file for the package it builds.
export default defineConfig({
  pack: {
    attw: true,
    dts: { sourcemap: true },
    entry: ['src/index.ts', 'src/plugin.ts'],
    // `publishConfig.exports` points the tarball at `dist`; the workspace reads
    // the source entry points directly, because Oxlint loads this config without
    // the `development` condition.
    exports: false,
    platform: 'neutral',
    publint: true,
    sourcemap: true,
    unbundle: true,
  },
  test: { include: ['test/**/*.test.ts'] },
});
