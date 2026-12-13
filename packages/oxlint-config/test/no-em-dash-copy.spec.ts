/* oxlint-disable endevops/no-em-dash-copy -- This suite's fixtures must contain em dashes. */
import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const rule = 'no-em-dash-copy';

const expectCleanTsx = (source: string) => expectCleanWith(rule, source, 'fixture.tsx');
const expectReported = (source: string) => expectReportedWith(rule, source, /No em dashes in product copy/u);
const expectReportedTsx = (source: string) => expectReportedWith(rule, source, /No em dashes in product copy/u, 'fixture.tsx');

describe('endevops/no-em-dash-copy', () => {
  it('allows em dashes in comments and regex literals', () => {
    expectCleanWith(
      rule,
      `
      // Parses titles like "Issue — Browser".
      const title = /^ [–—-] \\S/u;
    `
    );
  });

  it('allows hyphens and en dashes', () => {
    expectCleanWith(rule, `const label = 'Refresh failed - retry 1–2';`);
  });

  it('reports a string literal', () => {
    expectReported(`const label = 'Refresh failed — retry';`);
  });

  it('reports a template literal', () => {
    expectReported('const label = `${name} — ${kind}`;');
  });

  it('reports JSX text', () => {
    expectReportedTsx(`const node = <p>Run a prompt — on an interval</p>;`);
  });

  it('allows a clean JSX text', () => {
    expectCleanTsx(`const node = <p>Run a prompt, on an interval</p>;`);
  });
});
