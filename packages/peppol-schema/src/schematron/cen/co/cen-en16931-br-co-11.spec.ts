/**
 * @description Unit tests for CEN-EN16931-BR-CO-11.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931BrCo11 } from './cen-en16931-br-co-11.ts';

describe('CEN-EN16931-BR-CO-11', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931BrCo11(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.allowanceCharges = [
        {
          allowanceChargeReason: undefined,
          allowanceChargeReasonCode: undefined,
          amount: { currencyId: 'EUR', value: 10 },
          baseAmount: undefined,
          chargeIndicator: false,
          taxCategory: { id: 'S', percent: 25, taxSchemeId: { id: 'VAT' } },
        },
      ];
      mutable.legalMonetaryTotal!.allowanceTotalAmount = { currencyId: 'EUR', value: 5 };
      const result = yield* validateCenEn16931BrCo11(document).pipe(Effect.result);
      assert(Result.isFailure(result));
      assert(result.failure.fields.length > 0);
      assert.deepStrictEqual(result.failure.fields, [
        { path: 'legalMonetaryTotal.allowanceTotalAmount.value', expected: 10, actual: 5 },
        { path: 'allowanceCharges[0].amount.value', expected: null, actual: 10 },
      ]);
    })
  );

  it.effect(
    'fails when a zero-amount allowance is present without an allowance total',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.legalMonetaryTotal!.allowanceTotalAmount = undefined;
      mutable.allowanceCharges = [
        { amount: { currencyId: 'EUR', value: 0 }, chargeIndicator: false, taxCategory: { id: 'S', percent: 25, taxSchemeId: { id: 'VAT' } } },
      ];
      const result = yield* validateCenEn16931BrCo11(document).pipe(Effect.result);
      assert(Result.isFailure(result));
      assert(result.failure.fields.length > 0);
      assert.deepStrictEqual(result.failure.fields, [
        { path: 'legalMonetaryTotal.allowanceTotalAmount.value', expected: 0, actual: null },
        { path: 'allowanceCharges[0].amount.value', expected: null, actual: 0 },
      ]);
    })
  );
});
