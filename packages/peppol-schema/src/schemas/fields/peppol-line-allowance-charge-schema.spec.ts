// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolLineAllowanceCharge } from './peppol-line-allowance-charge-schema.ts';

describe('PeppolLineAllowanceCharge', () => {
  const testSchema = new TestSchema.Asserts(PeppolLineAllowanceCharge);
  const decode = testSchema.decoding();

  it('should parse a line allowance', () => decode.succeed({ amount: { currencyId: 'EUR', value: 20 }, chargeIndicator: false }));

  it('should parse a line charge', () => decode.succeed({ amount: { currencyId: 'EUR', value: 10 }, chargeIndicator: true }));

  it('should parse a line allowance with reason and multiplier', () =>
    decode.succeed({
      allowanceChargeReason: 'Discount',
      allowanceChargeReasonCode: '41',
      amount: { currencyId: 'EUR', value: 20 },
      chargeIndicator: false,
      multiplierFactorNumeric: 20,
    }));

  it('should reject a line allowance charge without a charge indicator', () =>
    decode.fail({ amount: { currencyId: 'EUR', value: 20 } }, 'unable to decode line allowance charge'));

  it('should reject a line allowance charge without an amount', () => decode.fail({ chargeIndicator: false }, 'Missing key\n  at ["amount"]'));
});
