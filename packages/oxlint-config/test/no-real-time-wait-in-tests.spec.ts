import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

const filename = 'fixture.test.ts';
const realClock = [{ message: /Real-clock wait in a test/u }];
const undriven = [{ message: /never fire without `TestClock\.adjust`/u }];

describe('endevops/no-real-time-wait-in-tests', () => {
  runRule('no-real-time-wait-in-tests', {
    valid: [
      {
        name: 'allows TestClock-driven sleeps and timeout safety nets',
        filename,
        code: `
      import { it } from '@effect/vitest';

      it.effect('fires after a minute', () =>
        Effect.gen(function* () {
          const fiber = yield* Effect.sleep('1 minute').pipe(Effect.forkChild);
          yield* TestClock.adjust('1 minute');
          yield* fiber.await;
        })
      );

      it.live('spawns a fixture', () => Effect.void.pipe(Effect.timeout('5 seconds')));
    `,
      },
      {
        name: 'ignores sleeps inside strings and child-process script templates',
        filename,
        code: `
      import { it } from '@effect/vitest';

      it.live('runs a script', () =>
        Effect.sync(() => [
          'setTimeout(() => process.exit(0), 50)',
          \`await new Promise((resolve) => setTimeout(resolve, 10)); Effect.sleep(1)\`,
        ])
      );
    `,
      },
      {
        name: 'ignores shared helpers in files that drive the TestClock',
        filename,
        code: `
      import { it } from '@effect/vitest';

      const slowStep = (delay: number) =>
        Effect.gen(function* () {
          if (delay > 0) yield* Effect.sleep(delay);
        });

      it.effect('advances', () => slowStep(5).pipe(Effect.andThen(TestClock.adjust(5))));
    `,
      },
      {
        name: 'ignores bare setTimeout callbacks outside promise executors',
        filename,
        code: `
      import { it } from 'vitest';

      it('schedules work', () => {
        const handle = setTimeout(() => {}, 1000);
        clearTimeout(handle);
      });
    `,
      },
      {
        name: 'ignores non-test files',
        filename: 'fixture.ts',
        code: `
        const it = { live: (_name: string, run: () => unknown) => run() };
        it.live('waits', () => Effect.sleep('1 second'));
      `,
      },
    ],
    invalid: [
      {
        name: 'reports Effect.sleep under it.live',
        filename,
        code: `
        import { it } from '@effect/vitest';

        it.live('waits', () => Effect.sleep('50 millis'));
      `,
        errors: realClock,
      },
      {
        name: 'reports Effect.delay under plain it',
        filename,
        code: `
        import { it } from 'vitest';

        it('delays', async () => {
          await Effect.runPromise(Effect.void.pipe(Effect.delay('10 millis')));
        });
      `,
        errors: realClock,
      },
      {
        name: 'reports it.effect inside an excludeTestServices layer as a real-clock wait',
        filename,
        code: `
        import { it } from '@effect/vitest';

        it.layer(Layer.empty, { excludeTestServices: true })('live services', it => {
          it.effect('waits', () => Effect.sleep('10 millis'));
        });
      `,
        errors: realClock,
      },
      {
        name: 'reports it.effect sleeps in files that never adjust the TestClock',
        filename,
        code: `
        import { it } from '@effect/vitest';

        it.effect('hangs', () => Effect.sleep('200 millis'));
      `,
        errors: undriven,
      },
      {
        name: 'reports polling helpers even when the file drives the TestClock',
        filename,
        code: `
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
        errors: realClock,
      },
      {
        name: 'reports promise-wrapped setTimeout in vitest tests',
        filename,
        code: `
        import { it } from 'vitest';

        it.each([1])('waits %s', async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
        });
      `,
        errors: realClock,
      },
      {
        name: 'reports timers/promises helpers',
        filename,
        code: `
        import * as NodeTimers from 'node:timers/promises';
        import { setTimeout as sleep } from 'node:timers/promises';
        import { it } from 'vitest';

        it('waits', async () => {
          await NodeTimers.setTimeout(10);
          await sleep(10);
        });
      `,
        errors: [...realClock, ...realClock],
      },
    ],
  });
});
