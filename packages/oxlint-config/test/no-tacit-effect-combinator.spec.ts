import { describe, expect, it } from 'vite-plus/test';

import { lint } from './harness.ts';

const rule = 'no-tacit-effect-combinator';
const module = "import { Digest } from 'effect/crypto';\nimport { Effect } from 'effect';\n";

describe('endevops/no-tacit-effect-combinator', () => {
  it('reports a bare callback in the data-last form', () => {
    const { output, status } = lint(rule, `${module}export const program = Effect.succeed(1).pipe(Effect.flatMap(decode));`);

    expect(status).toBe(1);
    expect(output).toContain('endevops(no-tacit-effect-combinator)');
  });

  it('leaves a data-first call alone, because its first argument is the effect', () => {
    const { output, status } = lint(rule, `${module}export const program = Effect.flatMap(Digest.Digest, service => service.digest());`);

    expect(output).not.toContain('endevops(no-tacit-effect-combinator)');
    expect(status).toBe(0);
  });

  it('fixes the data-last form with an arrow', () => {
    const { fixed } = lint(rule, `${module}export const program = Effect.succeed(1).pipe(Effect.flatMap(decode));`, true);

    expect(fixed).toContain('Effect.flatMap(a => decode(a))');
  });
});
