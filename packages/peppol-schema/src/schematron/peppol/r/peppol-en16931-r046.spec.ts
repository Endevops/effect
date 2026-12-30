/**
 * @description Unit tests for PEPPOL-EN16931-R046 (item net price = gross price - allowance amount).
 */

/**
 * @effect-diagnostics nodeBuiltinImport:off
 */
import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample, decodeFixture, fixtures } from '#/test/test-utils.ts';

import { validatePeppolEn16931R046 } from './peppol-en16931-r046.ts';

describe('PEPPOL-EN16931-R046 (item net price = gross price - allowance amount)', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolEn16931R046(document);
    })
  );

  it.effect(
    'fails when the price amount differs from base amount minus allowance amount',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const lines = (document as unknown as MutablePeppolDocument).invoiceLines!;
      const line = lines[0];
      if (line === undefined) {
        throw new Error('base example has no invoice line');
      }
      const altered = {
        ...document,
        invoiceLines: [
          {
            ...line,
            price: {
              ...line.price,
              priceAmount: { currencyId: 'EUR', value: 100 },
              allowanceCharge: { amount: { currencyId: 'EUR', value: 10 }, baseAmount: { currencyId: 'EUR', value: 50 }, chargeIndicator: false },
            },
          },
          ...lines.slice(1),
        ],
      } as unknown as PeppolDocument;
      const result = yield* validatePeppolEn16931R046(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
      if (Result.isFailure(result)) {
        const fields = result.failure.fields ?? [];
        assert(fields.length > 0);
        assert(fields[0]?.path === 'invoiceLines[0].price.allowanceCharge.baseAmount.value');
        assert(fields[0]?.expected === 110);
        assert(fields[0]?.actual === 50);
        const operands = fields.slice(1);
        assert(operands.length === 2);
        for (const operand of operands) {
          assert(operand.expected === null);
        }
        assert(operands[0]?.path === 'invoiceLines[0].price.priceAmount.value');
        assert(operands[0]?.actual === 100);
        assert(operands[1]?.path === 'invoiceLines[0].price.allowanceCharge.amount.value');
        assert(operands[1]?.actual === 10);
      }
    })
  );

  it.effect(
    'R044 and R046 should pass on the allowance example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeFixture(fixtures.allowance));
      yield* validatePeppolEn16931R046(document);
    })
  );
});
