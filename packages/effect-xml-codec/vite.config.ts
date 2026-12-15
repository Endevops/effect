import { defineConfig } from 'vite-plus';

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
