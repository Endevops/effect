/**
 * @description Unit tests for CEN-EN16931-BR-43.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931Br43 } from './cen-en16931-br-43.ts';

describe('CEN-EN16931-BR-43', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931Br43(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.invoiceLines![0]!.allowanceCharges = [
        { allowanceChargeReason: undefined, allowanceChargeReasonCode: undefined, amount: undefined, baseAmount: undefined, chargeIndicator: true },
      ];
      const result = yield* validateCenEn16931Br43(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
