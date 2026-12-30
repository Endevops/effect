// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolLinePriceAllowanceCharge } from './peppol-line-price-allowance-charge-schema.ts';

const validAllowanceCharge = { amount: { currencyId: 'EUR', value: 200 }, chargeIndicator: false };

describe('PeppolLinePriceAllowanceCharge', () => {
  const testSchema = new TestSchema.Asserts(PeppolLinePriceAllowanceCharge);
  const decode = testSchema.decoding();

  it('should parse a valid price allowance charge', () => decode.succeed(validAllowanceCharge));

  it('should parse with an optional baseAmount', () => decode.succeed({ ...validAllowanceCharge, baseAmount: { currencyId: 'EUR', value: 1000 } }));

  it('should reject chargeIndicator true', () =>
    decode.fail(
      { ...validAllowanceCharge, chargeIndicator: true },
      'PEPPOL-EN16931-R044: Charge on price level is NOT allowed. Only value \'false\' allowed.\n  at ["chargeIndicator"]'
    ));

  it('should reject a missing chargeIndicator', () =>
    decode.fail({ amount: { currencyId: 'EUR', value: 200 } }, 'Missing key\n  at ["chargeIndicator"]'));

  it('should reject a missing amount', () => decode.fail({ chargeIndicator: false }, 'Missing key\n  at ["amount"]'));
});
