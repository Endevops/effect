import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const rule = 'no-real-time-wait-in-tests';
const filename = 'fixture.test.ts';
const expectClean = (source: string, file = filename) => expectCleanWith(rule, source, file);
const expectReported = (source: string, expected: RegExp, file = filename) => expectReportedWith(rule, source, expected, file);

const REAL_CLOCK = /Real-clock wait in a test/u;
const UNDRIVEN = /never fire without `TestClock\.adjust`/u;

describe('endevops/no-real-time-wait-in-tests', () => {
  it('allows TestClock-driven sleeps and timeout safety nets', () => {
    expectClean(`
      import { it } from '@effect/vitest';

      it.effect('fires after a minute', () =>
        Effect.gen(function* () {
          const fiber = yield* Effect.sleep('1 minute').pipe(Effect.forkChild);
          yield* TestClock.adjust('1 minute');
          yield* fiber.await;
        })
      );

      it.live('spawns a fixture', () => Effect.void.pipe(Effect.timeout('5 seconds')));
    `);
  });

  it('ignores sleeps inside strings and child-process script templates', () => {
    expectClean(`
      import { it } from '@effect/vitest';

      it.live('runs a script', () =>
        Effect.sync(() => [
          'setTimeout(() => process.exit(0), 50)',
          \`await new Promise((resolve) => setTimeout(resolve, 10)); Effect.sleep(1)\`,
        ])
      );
    `);
  });

  it('ignores shared helpers in files that drive the TestClock', () => {
    expectClean(`
      import { it } from '@effect/vitest';

      const slowStep = (delay: number) =>
        Effect.gen(function* () {
          if (delay > 0) yield* Effect.sleep(delay);
        });

      it.effect('advances', () => slowStep(5).pipe(Effect.andThen(TestClock.adjust(5))));
    `);
  });

  it('ignores bare setTimeout callbacks outside promise executors', () => {
    expectClean(`
      import { it } from 'vitest';

      it('schedules work', () => {
        const handle = setTimeout(() => {}, 1000);
        clearTimeout(handle);
      });
    `);
  });

  it('reports Effect.sleep under it.live', () => {
    expectReported(
      `
        import { it } from '@effect/vitest';

        it.live('waits', () => Effect.sleep('50 millis'));
      `,
      REAL_CLOCK
    );
  });

  it('reports Effect.delay under plain it', () => {
    expectReported(
      `
        import { it } from 'vitest';

        it('delays', async () => {
          await Effect.runPromise(Effect.void.pipe(Effect.delay('10 millis')));
        });
      `,
      REAL_CLOCK
    );
  });

  it('reports it.effect inside an excludeTestServices layer as a real-clock wait', () => {
    expectReported(
      `
        import { it } from '@effect/vitest';

        it.layer(Layer.empty, { excludeTestServices: true })('live services', it => {
          it.effect('waits', () => Effect.sleep('10 millis'));
        });
      `,
      REAL_CLOCK
    );
  });

  it('reports it.effect sleeps in files that never adjust the TestClock', () => {
    expectReported(
      `
        import { it } from '@effect/vitest';

        it.effect('hangs', () => Effect.sleep('200 millis'));
      `,
      UNDRIVEN
    );
  });

  it('reports polling helpers even when the file drives the TestClock', () => {
    expectReported(
      `
        import { it } from '@effect/vitest';

        let ready = false;
        const waitUntilReady = Effect.gen(function* () {
          while (!ready) {
            yield* Effect.sleep('10 millis');
          }
        });

        it.effect('advances', () => TestClock.adjust(1));
        it.live('waits', () => waitUntilReady);
      `,
      REAL_CLOCK
    );
  });

  it('reports promise-wrapped setTimeout in vitest tests', () => {
    expectReported(
      `
        import { it } from 'vitest';

        it.each([1])('waits %s', async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
        });
      `,
      REAL_CLOCK
    );
  });

  it('reports timers/promises helpers', () => {
    expectReported(
      `
        import * as NodeTimers from 'node:timers/promises';
        import { setTimeout as sleep } from 'node:timers/promises';
        import { it } from 'vitest';

        it('waits', async () => {
          await NodeTimers.setTimeout(10);
          await sleep(10);
        });
      `,
      REAL_CLOCK
    );
  });

  it('ignores non-test files', () => {
    expectClean(
      `
        const it = { live: (_name: string, run: () => unknown) => run() };
        it.live('waits', () => Effect.sleep('1 second'));
      `,
      'fixture.ts'
    );
  });
});
