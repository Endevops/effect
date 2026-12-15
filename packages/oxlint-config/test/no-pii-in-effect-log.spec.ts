import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

const effect = "import { Effect } from 'effect';\n";
const personalData = [{ message: /personal data/u }];

describe('endevops/no-pii-in-effect-log', () => {
  runRule('no-pii-in-effect-log', {
    valid: [
      {
        name: 'allows literal messages and masked values',
        code: `${effect}
      Effect.logInfo('Verification email sent');
      Effect.logTrace('Fetching customer').pipe(Effect.annotateLogs({ count: 3 }));
      Effect.logDebug({ email: maskEmail(email) });
      Other.logInfo({ email });
    `,
      },
      { name: 'ignores log calls in a DEV-only branch', code: `${effect}if (import.meta.env.DEV) { Effect.logInfo({ email }); }` },
      {
        name: 'ignores log calls on a namespace import from another Effect module',
        code: `import * as Other from 'effect/Other';\nOther.logInfo({ email });`,
      },
    ],
    invalid: [
      { name: 'reports PII in an argument', code: `${effect}Effect.logTrace('Fetching', { email: data.email });`, errors: personalData },
      { name: 'reports PII in an interpolated message', code: `${effect}Effect.logInfo(\`Hello \${firstName}\`);`, errors: personalData },
      { name: 'resolves an aliased Effect import', code: "import { Effect as E } from 'effect';\nE.logInfo({ firstName });", errors: personalData },
      {
        name: 'resolves a namespace import from effect/Effect',
        code: `import * as Effect from 'effect/Effect';\nEffect.logInfo({ email });`,
        errors: personalData,
      },
      {
        name: 'resolves an aliased namespace import from effect/Effect',
        code: `import * as E from 'effect/Effect';\nE.logInfo({ firstName });`,
        errors: personalData,
      },
    ],
  });
});
