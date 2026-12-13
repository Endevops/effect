import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const rule = 'require-suppression-reason';

// Two cases carry JSX, which only parses in a .tsx fixture.
const expectCleanTsx = (source: string) => expectCleanWith(rule, source, 'fixture.tsx');
const expectReportedTsx = (source: string, expected: RegExp) => expectReportedWith(rule, source, expected, 'fixture.tsx');

describe('endevops/require-suppression-reason', () => {
  it('allows a directive with a -- reason', () => {
    expectCleanWith(
      rule,
      `
      // oxlint-disable-next-line no-control-regex -- ANSI sequences start with ESC.
      const ansi = /\\x1b\\[/;
      /* eslint-disable no-console -- this script reports to the terminal */
    `
    );
  });

  it('allows a directive explained by the comment above', () => {
    expectCleanTsx(`
      // Positions are stable for a given string.
      // oxlint-disable-next-line react/no-array-index-key
      const items = ['a'].map((item, index) => <li key={index}>{item}</li>);
    `);
  });

  it('allows stacked directives under one explanation', () => {
    expectCleanWith(
      rule,
      `
      // The fixture is invalid on purpose.
      // @ts-expect-error
      // oxlint-disable-next-line no-unused-vars
      const value: number = 'text';
    `
    );
  });

  it('allows a TypeScript directive followed by its reason', () => {
    expectCleanWith(
      rule,
      `
      // @ts-expect-error the fixture passes a string on purpose
      const count: number = 'text';
    `
    );
  });

  it('allows a directive in a JSX comment with a reason', () => {
    expectCleanTsx(`const el = <div>{/* oxlint-disable-next-line react/no-danger -- sanitized above */}</div>;`);
  });

  it('ignores enable directives', () => {
    expectCleanWith(rule, `/* oxlint-enable no-console */`);
  });

  it('allows an empty comment line between the reason and the directive', () => {
    expectCleanTsx(`
      // Positions are stable for a given string.
      //
      // oxlint-disable-next-line react/no-array-index-key
      const items = ['a'].map((item, index) => <li key={index}>{item}</li>);
    `);
  });

  it('reports a lint directive without a reason', () => {
    expectReportedWith(
      rule,
      `
      // oxlint-disable-next-line no-control-regex
      const ansi = /\\x1b\\[/;
    `,
      /end the directive with `-- reason`/u
    );
  });

  it('reports a file-level directive without a reason', () => {
    expectReportedWith(rule, `/* oxlint-disable eslint/no-useless-escape */`, /end the directive with/u);
  });

  it('reports a TypeScript directive without a reason', () => {
    expectReportedWith(
      rule,
      `
      // @ts-expect-error
      const count: number = 'text';
    `,
      /write the reason after the directive/u
    );
  });

  it('does not count a comment separated by a blank line', () => {
    expectReportedTsx(
      `
      // Positions are stable for a given string.

      // oxlint-disable-next-line react/no-array-index-key
      const items = ['a'].map((item, index) => <li key={index}>{item}</li>);
    `,
      /end the directive with/u
    );
  });

  it('does not count an empty comment above', () => {
    expectReportedTsx(
      `
      //
      /* */
      // oxlint-disable-next-line react/no-array-index-key
      const items = ['a'].map((item, index) => <li key={index}>{item}</li>);
    `,
      /end the directive with/u
    );
  });

  it('does not count a trailing comment on the code line above', () => {
    expectReportedWith(
      rule,
      `
      const first = 1; // the first value
      const second = 2; // oxlint-disable-line no-unused-vars
    `,
      /end the directive with/u
    );
  });
});
