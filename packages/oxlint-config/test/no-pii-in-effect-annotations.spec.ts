import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const expectClean = (rule: string, source: string) => expectCleanWith(rule, source);
const expectReported = (rule: string, source: string) => expectReportedWith(rule, source, /personal data/u);

const effect = "import { Effect } from 'effect';\n";

describe('endevops/no-pii-in-effect-annotations', () => {
  it('allows non-PII annotations', () => {
    expectClean(
      'no-pii-in-effect-annotations',
      `${effect}
      Effect.annotateLogs({ duration, method });
      Effect.annotateCurrentSpan({ status });
      Other.annotateLogs({ email });
    `
    );
  });

  it('reports PII attached to logs and spans', () => {
    expectReported('no-pii-in-effect-annotations', `${effect}Effect.annotateLogs({ email });`);
    expectReported('no-pii-in-effect-annotations', `${effect}Effect.annotateCurrentSpan({ ipAddress });`);
  });

  it('ignores annotations in a DEV-only branch', () => {
    expectClean('no-pii-in-effect-annotations', `${effect}if (import.meta.env.DEV) { Effect.annotateLogs({ email }); }`);
  });
});
