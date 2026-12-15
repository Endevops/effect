/* oxlint-disable endevops/no-em-dash-copy -- This suite's fixtures must contain em dashes. */
import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

describe('endevops/no-em-dash-copy', () => {
  runRule('no-em-dash-copy', {
    valid: [
      {
        name: 'allows em dashes in comments and regex literals',
        code: `
      // Parses titles like "Issue — Browser".
      const title = /^ [–—-] \\S/u;
    `,
      },
      { name: 'allows hyphens and en dashes', code: `const label = 'Refresh failed - retry 1–2';` },
      { name: 'allows a clean JSX text', code: `const node = <p>Run a prompt, on an interval</p>;`, filename: 'fixture.tsx' },
    ],
    invalid: [
      { name: 'reports a string literal', code: `const label = 'Refresh failed — retry';`, errors: [{ message: /No em dashes in product copy/u }] },
      { name: 'reports a template literal', code: 'const label = `${name} — ${kind}`;', errors: [{ message: /No em dashes in product copy/u }] },
      {
        name: 'reports JSX text',
        code: `const node = <p>Run a prompt — on an interval</p>;`,
        filename: 'fixture.tsx',
        errors: [{ message: /No em dashes in product copy/u }],
      },
    ],
  });
});
