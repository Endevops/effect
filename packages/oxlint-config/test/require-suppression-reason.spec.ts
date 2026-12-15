import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

// Two cases carry JSX, which only parses in a .tsx fixture.
const tsx = 'fixture.tsx';
const directive = [{ message: /end the directive with `-- reason`/u }];
const directiveAny = [{ message: /end the directive with/u }];

describe('endevops/require-suppression-reason', () => {
  runRule('require-suppression-reason', {
    valid: [
      {
        name: 'allows a directive with a -- reason',
        code: `
      // oxlint-disable-next-line no-control-regex -- ANSI sequences start with ESC.
      const ansi = /\\x1b\\[/;
      /* eslint-disable no-console -- this script reports to the terminal */
    `,
      },
      {
        name: 'allows a directive explained by the comment above',
        filename: tsx,
        code: `
      // Positions are stable for a given string.
      // oxlint-disable-next-line react/no-array-index-key
      const items = ['a'].map((item, index) => <li key={index}>{item}</li>);
    `,
      },
      {
        name: 'allows stacked directives under one explanation',
        code: `
      // The fixture is invalid on purpose.
      // @ts-expect-error
      // oxlint-disable-next-line no-unused-vars
      const value: number = 'text';
    `,
      },
      {
        name: 'allows a TypeScript directive followed by its reason',
        code: `
      // @ts-expect-error the fixture passes a string on purpose
      const count: number = 'text';
    `,
      },
      {
        name: 'allows a directive in a JSX comment with a reason',
        filename: tsx,
        code: `const el = <div>{/* oxlint-disable-next-line react/no-danger -- sanitized above */}</div>;`,
      },
      { name: 'ignores enable directives', code: `/* oxlint-enable no-console */` },
      {
        name: 'allows an empty comment line between the reason and the directive',
        filename: tsx,
        code: `
      // Positions are stable for a given string.
      //
      // oxlint-disable-next-line react/no-array-index-key
      const items = ['a'].map((item, index) => <li key={index}>{item}</li>);
    `,
      },
    ],
    invalid: [
      {
        name: 'reports a lint directive without a reason',
        code: `
      // oxlint-disable-next-line no-control-regex
      const ansi = /\\x1b\\[/;
    `,
        errors: directive,
      },
      { name: 'reports a file-level directive without a reason', code: `/* oxlint-disable eslint/no-useless-escape */`, errors: directiveAny },
      {
        name: 'reports a TypeScript directive without a reason',
        code: `
      // @ts-expect-error
      const count: number = 'text';
    `,
        errors: [{ message: /write the reason after the directive/u }],
      },
      {
        name: 'does not count a comment separated by a blank line',
        filename: tsx,
        code: `
      // Positions are stable for a given string.

      // oxlint-disable-next-line react/no-array-index-key
      const items = ['a'].map((item, index) => <li key={index}>{item}</li>);
    `,
        errors: directiveAny,
      },
      {
        name: 'does not count an empty comment above',
        filename: tsx,
        code: `
      //
      /* */
      // oxlint-disable-next-line react/no-array-index-key
      const items = ['a'].map((item, index) => <li key={index}>{item}</li>);
    `,
        errors: directiveAny,
      },
      {
        name: 'does not count a trailing comment on the code line above',
        code: `
      const first = 1; // the first value
      const second = 2; // oxlint-disable-line no-unused-vars
    `,
        errors: directiveAny,
      },
    ],
  });
});
