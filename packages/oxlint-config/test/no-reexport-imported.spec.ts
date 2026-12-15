import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

describe('endevops/no-reexport-imported', () => {
  runRule('no-reexport-imported', {
    valid: [
      { name: 'allows exporting locally declared values', code: `const plan = 1;\nexport { plan };\n` },
      { name: 'allows importing without exporting', code: `import { plan } from './plan';\nexport const value = plan;\n` },
      { name: 'allows re-exporting a name this file does not import', code: `export type { AppPlanWithStripe } from '#/auth/effect/data';\n` },
      { name: 'allows export star', code: `export * from './plan';\n` },
    ],
    invalid: [
      {
        name: 'reports re-exporting an imported value',
        code: `import { AppPlanWithStripe } from '#/auth/effect/data';\nexport { AppPlanWithStripe };\n`,
        errors: [{ message: /two entry points/u }],
      },
      {
        name: 'reports re-exporting an imported type from the import source',
        code: `import type { AppPlanWithStripe } from '#/auth/effect/data';\nexport type { AppPlanWithStripe } from '#/auth/effect/data';\n`,
        errors: [{ message: /'AppPlanWithStripe' is imported from '#\/auth\/effect\/data'/u }],
      },
      {
        name: 'reports a default import exported under another name',
        code: `import plan from './plan';\nexport { plan as default };\n`,
        errors: [{ message: /'plan'/u }],
      },
    ],
  });
});
