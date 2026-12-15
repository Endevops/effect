import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

const effect = "import { Effect } from 'effect';\n";
const personalData = [{ message: /personal data/u }];

describe('endevops/no-pii-in-effect-annotations', () => {
  runRule('no-pii-in-effect-annotations', {
    valid: [
      {
        name: 'allows non-PII annotations',
        code: `${effect}
      Effect.annotateLogs({ duration, method });
      Effect.annotateCurrentSpan({ status });
      Other.annotateLogs({ email });
    `,
      },
      { name: 'ignores annotations in a DEV-only branch', code: `${effect}if (import.meta.env.DEV) { Effect.annotateLogs({ email }); }` },
    ],
    invalid: [
      { name: 'reports PII attached to logs', code: `${effect}Effect.annotateLogs({ email });`, errors: personalData },
      { name: 'reports PII attached to spans', code: `${effect}Effect.annotateCurrentSpan({ ipAddress });`, errors: personalData },
      {
        name: 'resolves a namespace import from effect/Effect',
        code: `import * as Effect from 'effect/Effect';\nEffect.annotateLogs({ email });`,
        errors: personalData,
      },
      {
        name: 'resolves an aliased namespace import from effect/Effect',
        code: `import * as E from 'effect/Effect';\nE.annotateCurrentSpan({ ipAddress });`,
        errors: personalData,
      },
    ],
  });
});
