// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolLinePrice } from './peppol-line-price-schema.ts';

describe('PeppolLinePrice', () => {
  const testSchema = new TestSchema.Asserts(PeppolLinePrice);
  const decode = testSchema.decoding();

  it('should parse a valid line price', () => decode.succeed({ priceAmount: { currencyId: 'EUR', value: 50 } }));

  it('should parse with optional baseQuantity and allowanceCharge', () =>
    decode.succeed({
      priceAmount: { currencyId: 'EUR', value: 50 },
      baseQuantity: { value: 1, unitCode: 'C62' },
      allowanceCharge: { amount: { currencyId: 'EUR', value: 200 }, chargeIndicator: false },
    }));

  it('should reject a missing priceAmount', () => decode.fail({ baseQuantity: { value: 1 } }, 'Missing key\n  at ["priceAmount"]'));

  it('should reject an allowanceCharge with chargeIndicator true', () =>
    decode.fail(
      { priceAmount: { currencyId: 'EUR', value: 50 }, allowanceCharge: { amount: { currencyId: 'EUR', value: 200 }, chargeIndicator: true } },
      'Expected { readonly "chargeIndicator": false, ... } | undefined\n  at ["allowanceCharge"]'
    ));

  it('should reject a non-numeric baseQuantity value', () =>
    decode.fail({ priceAmount: { currencyId: 'EUR', value: 50 }, baseQuantity: { value: 'x' } }, 'Expected number\n  at ["baseQuantity"]["value"]'));
});
