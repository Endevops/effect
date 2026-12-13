import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const rule = 'no-test-timeout-or-unreasoned-skip';
const filename = 'fixture.test.ts';
const expectClean = (source: string, file = filename) => expectCleanWith(rule, source, file);
const expectReported = (source: string, expected: RegExp, file = filename) => expectReportedWith(rule, source, expected, file);

const TIMEOUT = /project timeout is the ceiling/u;
const SKIP = /quarantine: #1234/u;

describe('endevops/no-test-timeout-or-unreasoned-skip', () => {
  it('allows tests without overrides, conditional skips, and waitFor timeouts', () => {
    expectClean(`
      import { describe, it, vi } from 'vitest';

      describe.skipIf(process.env.CI)('suite', () => {
        it.runIf(true)('runs', async () => {
          await vi.waitFor(() => {}, { timeout: 10_000 });
        });
        it.each([1, 2])('handles %s', value => {});
      });
      vi.setConfig({ restoreMocks: true });
    `);
  });

  it('allows a skip with a quarantine issue or a GitHub issue URL', () => {
    expectClean(`
      import { describe, it } from 'vitest';

      // quarantine: #1234 flakes on Windows until the pty fix lands
      it.skip('pending', () => {});

      // https://github.com/pingdotgg/t3code/issues/42
      describe.only('focused', () => {});
    `);
  });

  it('allows a computed skip option, which is a platform gate like skipIf', () => {
    expectClean(`
      import { it } from 'vitest';
      const windowsHost = process.platform === 'win32';
      it.each([{ name: 'a' }])('x $name', { skip: windowsHost }, () => {});
    `);
  });

  it('reports a numeric timeout on it.effect', () => {
    expectReported(
      `
        import { it } from '@effect/vitest';

        it.effect('slow', () => Effect.void, 20_000);
      `,
      TIMEOUT
    );
  });

  it('reports retries and options-first timeouts', () => {
    expectReported(
      `
        import { beforeEach, describe, it } from 'vitest';

        describe('suite', () => {
          beforeEach(() => {}, 60_000);
          it('flaky', () => {}, { retry: 3 });
          it('slow', { timeout: 30_000 }, () => {});
        });
      `,
      TIMEOUT
    );
  });

  it('reports vi.setConfig timeouts', () => {
    expectReported(
      `
        import { vi } from 'vitest';

        vi.setConfig({ testTimeout: 30_000 });
      `,
      TIMEOUT
    );
  });

  it('reports a skip whose comment has no issue', () => {
    expectReported(
      `
        import { it } from '@effect/vitest';

        // flaky, will fix later
        it.effect.skip('pending', () => Effect.void);
      `,
      SKIP
    );
  });

  it('reports todo, only, bracket-access skip, and the x/f aliases', () => {
    expectReported(
      `
        import { describe, it, test } from 'vitest';

        test.todo('later');
        describe.only('focused', () => {});
        it['skip']('later', () => {});
        xit('disabled', () => {});
      `,
      SKIP
    );
  });

  it('allows timeouts in opt-in live provider suites but still reports option-object skips', () => {
    expectClean(
      `
        import { it } from '@effect/vitest';

        it.live('real turn', () => Effect.void, 360_000);
      `,
      'Provider.live.test.ts'
    );
    expectReported(
      `
        import { it } from 'vitest';
        it('later', { skip: true }, () => {});
      `,
      SKIP,
      'Provider.live.test.ts'
    );
  });

  it('ignores non-test files', () => {
    expectClean(
      `
        const it = (_name: string, _fn: () => void, _ms: number) => {};
        it('x', () => {}, 1_000);
      `,
      'fixture.ts'
    );
  });
});
