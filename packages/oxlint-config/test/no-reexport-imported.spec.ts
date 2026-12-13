import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const rule = 'no-reexport-imported';

describe('endevops/no-reexport-imported', () => {
  it('reports re-exporting an imported value', () => {
    expectReportedWith(rule, `import { AppPlanWithStripe } from '#/auth/effect/data';\nexport { AppPlanWithStripe };\n`, /two entry points/u);
  });

  it('reports re-exporting an imported type from the import source', () => {
    expectReportedWith(
      rule,
      `import type { AppPlanWithStripe } from '#/auth/effect/data';\nexport type { AppPlanWithStripe } from '#/auth/effect/data';\n`,
      /'AppPlanWithStripe' is imported from '#\/auth\/effect\/data'/u
    );
  });

  it('reports a default import exported under another name', () => {
    expectReportedWith(rule, `import plan from './plan';\nexport { plan as default };\n`, /'plan'/u);
  });

  it('allows exporting locally declared values', () => {
    expectCleanWith(rule, `const plan = 1;\nexport { plan };\n`);
  });

  it('allows importing without exporting', () => {
    expectCleanWith(rule, `import { plan } from './plan';\nexport const value = plan;\n`);
  });

  it('allows re-exporting a name this file does not import', () => {
    expectCleanWith(rule, `export type { AppPlanWithStripe } from '#/auth/effect/data';\n`);
  });

  it('allows export star', () => {
    expectCleanWith(rule, `export * from './plan';\n`);
  });
});
