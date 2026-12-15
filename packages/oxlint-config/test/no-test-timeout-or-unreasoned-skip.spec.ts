import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

const filename = 'fixture.test.ts';
const timeout = [{ message: /project timeout is the ceiling/u }];
const skip = [{ message: /quarantine: #1234/u }];

describe('endevops/no-test-timeout-or-unreasoned-skip', () => {
  runRule('no-test-timeout-or-unreasoned-skip', {
    valid: [
      {
        name: 'allows tests without overrides, conditional skips, and waitFor timeouts',
        filename,
        code: `
      import { describe, it, vi } from 'vitest';

      describe.skipIf(process.env.CI)('suite', () => {
        it.runIf(true)('runs', async () => {
          await vi.waitFor(() => {}, { timeout: 10_000 });
        });
        it.each([1, 2])('handles %s', value => {});
      });
      vi.setConfig({ restoreMocks: true });
    `,
      },
      {
        name: 'allows a skip with a quarantine issue or a GitHub issue URL',
        filename,
        code: `
      import { describe, it } from 'vitest';

      // quarantine: #1234 flakes on Windows until the pty fix lands
      it.skip('pending', () => {});

      // https://github.com/pingdotgg/t3code/issues/42
      describe.only('focused', () => {});
    `,
      },
      {
        name: 'allows a computed skip option, which is a platform gate like skipIf',
        filename,
        code: `
      import { it } from 'vitest';
      const windowsHost = process.platform === 'win32';
      it.each([{ name: 'a' }])('x $name', { skip: windowsHost }, () => {});
    `,
      },
      {
        name: 'allows timeouts in opt-in live provider suites',
        filename: 'Provider.live.test.ts',
        code: `
        import { it } from '@effect/vitest';

        it.live('real turn', () => Effect.void, 360_000);
      `,
      },
      {
        name: 'ignores non-test files',
        filename: 'fixture.ts',
        code: `
        const it = (_name: string, _fn: () => void, _ms: number) => {};
        it('x', () => {}, 1_000);
      `,
      },
    ],
    invalid: [
      {
        name: 'reports a numeric timeout on it.effect',
        filename,
        code: `
        import { it } from '@effect/vitest';

        it.effect('slow', () => Effect.void, 20_000);
      `,
        errors: timeout,
      },
      {
        name: 'reports retries and options-first timeouts',
        filename,
        code: `
        import { beforeEach, describe, it } from 'vitest';

        describe('suite', () => {
          beforeEach(() => {}, 60_000);
          it('flaky', () => {}, { retry: 3 });
          it('slow', { timeout: 30_000 }, () => {});
        });
      `,
        errors: [...timeout, ...timeout, ...timeout],
      },
      {
        name: 'reports vi.setConfig timeouts',
        filename,
        code: `
        import { vi } from 'vitest';

        vi.setConfig({ testTimeout: 30_000 });
      `,
        errors: timeout,
      },
      {
        name: 'reports a skip whose comment has no issue',
        filename,
        code: `
        import { it } from '@effect/vitest';

        // flaky, will fix later
        it.effect.skip('pending', () => Effect.void);
      `,
        errors: skip,
      },
      {
        name: 'reports todo, only, bracket-access skip, and the x/f aliases',
        filename,
        code: `
        import { describe, it, test } from 'vitest';

        test.todo('later');
        describe.only('focused', () => {});
        it['skip']('later', () => {});
        xit('disabled', () => {});
      `,
        errors: [...skip, ...skip, ...skip, ...skip],
      },
      {
        name: 'still reports option-object skips in live provider suites',
        filename: 'Provider.live.test.ts',
        code: `
        import { it } from 'vitest';
        it('later', { skip: true }, () => {});
      `,
        errors: skip,
      },
    ],
  });
});
