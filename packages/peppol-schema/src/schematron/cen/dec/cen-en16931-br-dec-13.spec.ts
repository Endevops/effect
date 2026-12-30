/**
 * @description Unit tests for CEN-EN16931-BR-DEC-13.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Array from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931BrDec13 } from './cen-en16931-br-dec-13.ts';

describe('CEN-EN16931-BR-DEC-13', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931BrDec13(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.taxTotals = Array.map(mutable.taxTotals!, total => ({ ...total, taxAmount: { ...total?.taxAmount, value: 331.256 } }));
      const result = yield* validateCenEn16931BrDec13(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
