import type { AttwOptions, ExportsOptions, PublintOptions, WithEnabled } from 'vite-plus/pack';

import { defineConfig } from 'vite-plus';

const define: Record<string, string> = {
  'import.meta.env.DEV': 'undefined',
  'import.meta.env.MODE': '"production"',
  'import.meta.vitest': 'undefined',
};

const exports: ExportsOptions = {
  devExports: 'development',
  packageJson: true,
  bin: { 'generate-translations': './scripts/generate-translations.ts' },
};

const attw: WithEnabled<AttwOptions> = { profile: 'esm-only', enabled: true };
const publint: WithEnabled<PublintOptions> = { enabled: true };

// Package-level build settings. Lint, format and test live in the workspace
// root `vite.config.ts`; `vp pack` reads this file for the package it builds.
// The library entries keep their pre-monorepo `dist/*.js` output names, and
// the translations CLI is a second, Node-platform entry bundled on its own.
export default defineConfig({
  pack: [
    {
      attw,
      define,
      deps: { onlyBundle: false },
      dts: { sourcemap: true },
      entry: {
        constants: './src/constants/index.ts',
        index: './src/index.ts',
        'invoice-response-codes': './src/invoice-response-codes/index.ts',
        schematron: './src/schematron/index.ts',
        validations: './src/peppol-validations/index.ts',
        values: './src/values.ts',
      },
      exports,
      platform: 'neutral',
      publint,
      sourcemap: true,
    },
    {
      attw,
      define,
      deps: { onlyBundle: false, alwaysBundle: () => true },
      dts: { enabled: false },
      entry: './scripts/generate-translations.ts',
      exports,
      minify: 'dce-only',
      outDir: './dist/bin',
      platform: 'node',
      publint,
      sourcemap: false,
    },
  ],
});
