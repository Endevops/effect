/**
 * @description Unit tests for CEN-EN16931-BR-AG-09.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931BrAg09 } from './cen-en16931-br-ag-09.ts';

describe('CEN-EN16931-BR-AG-09', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931BrAg09(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.taxTotals = [
        {
          taxAmount: { currencyId: 'EUR', value: 1 },
          taxSubtotals: [
            {
              taxAmount: { currencyId: 'EUR', value: 1 },
              taxableAmount: { currencyId: 'EUR', value: 100 },
              taxCategory: { id: 'M', percent: 0, taxExemptionReason: undefined, taxExemptionReasonCode: undefined, taxSchemeId: { id: 'VAT' } },
            },
          ],
        },
      ];
      const result = yield* validateCenEn16931BrAg09(document).pipe(Effect.result);
      assert(Result.isFailure(result));
      if (Result.isFailure(result)) {
        const fields = result.failure.fields ?? [];
        assert(fields.length > 0);
        assert(fields[0]?.path === 'taxTotals[0].taxSubtotals[0].taxAmount.value');
        assert(fields[0]?.expected === 0);
        assert(fields[0]?.actual === 1);
        const operands = fields.slice(1);
        assert(operands.length === 2);
        for (const operand of operands) {
          assert(operand.expected === null);
        }
        assert(operands[0]?.actual === 100);
        assert(operands[1]?.actual === 0);
      }
    })
  );
});
