/**
 * @description Unit tests for CEN-EN16931-BR-CO-14.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931BrCo14 } from './cen-en16931-br-co-14.ts';

describe('CEN-EN16931-BR-CO-14', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931BrCo14(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.taxTotals![0]!.taxAmount = { ...mutable.taxTotals![0]!.taxAmount, value: 1 };
      const result = yield* validateCenEn16931BrCo14(document).pipe(Effect.result);
      assert(Result.isFailure(result));
      assert(result.failure.fields.length > 0);
      assert.deepStrictEqual(result.failure.fields, [
        { path: 'taxTotals[0].taxAmount.value', expected: 331.25, actual: 1 },
        { path: 'taxTotals[0].taxSubtotals[0].taxAmount.value', expected: null, actual: 331.25 },
      ]);
    })
  );
});
