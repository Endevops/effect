/**
 * @description Unit tests for CEN-EN16931-BR-DEC-09.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931BrDec09 } from './cen-en16931-br-dec-09.ts';

describe('CEN-EN16931-BR-DEC-09', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931BrDec09(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.legalMonetaryTotal!.lineExtensionAmount = { ...mutable.legalMonetaryTotal!.lineExtensionAmount, value: 1.234 };
      const result = yield* validateCenEn16931BrDec09(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
