import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const expectClean = (rule: string, source: string) => expectCleanWith(rule, source);
const expectReported = (rule: string, source: string) => expectReportedWith(rule, source, /personal data/u);

const effect = "import { Effect } from 'effect';\n";

describe('endevops/no-pii-in-effect-log', () => {
  it('allows literal messages and masked values', () => {
    expectClean(
      'no-pii-in-effect-log',
      `${effect}
      Effect.logInfo('Verification email sent');
      Effect.logTrace('Fetching customer').pipe(Effect.annotateLogs({ count: 3 }));
      Effect.logDebug({ email: maskEmail(email) });
      Other.logInfo({ email });
    `
    );
  });

  it('reports PII in an argument or an interpolated message', () => {
    expectReported('no-pii-in-effect-log', `${effect}Effect.logTrace('Fetching', { email: data.email });`);
    expectReported('no-pii-in-effect-log', `${effect}Effect.logInfo(\`Hello \${firstName}\`);`);
  });

  it('resolves an aliased Effect import', () => {
    expectReported('no-pii-in-effect-log', "import { Effect as E } from 'effect';\nE.logInfo({ firstName });");
  });

  it('ignores log calls in a DEV-only branch', () => {
    expectClean('no-pii-in-effect-log', `${effect}if (import.meta.env.DEV) { Effect.logInfo({ email }); }`);
  });
});
