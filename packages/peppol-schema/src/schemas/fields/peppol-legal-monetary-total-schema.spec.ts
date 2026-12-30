// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolLegalMonetaryTotal } from './peppol-legal-monetary-total-schema.ts';

const amount = (value: number) => ({ currencyId: 'EUR', value });

const validTotal = {
  lineExtensionAmount: amount(3800),
  taxExclusiveAmount: amount(3600),
  taxInclusiveAmount: amount(4500),
  payableAmount: amount(4500),
};

describe('PeppolLegalMonetaryTotal', () => {
  const testSchema = new TestSchema.Asserts(PeppolLegalMonetaryTotal);
  const decode = testSchema.decoding();

  it('should parse a minimal legal monetary total', () => decode.succeed(validTotal));

  it('should parse a legal monetary total with optional amounts', () =>
    decode.succeed({
      ...validTotal,
      allowanceTotalAmount: amount(200),
      chargeTotalAmount: amount(0),
      payableRoundingAmount: amount(0),
      prepaidAmount: amount(0),
    }));

  it('should reject a total without a payable amount', () => {
    const { payableAmount: _payable, ...noPayable } = validTotal;
    return decode.fail(noPayable, 'Missing key\n  at ["payableAmount"]');
  });

  it('should reject a total without a tax inclusive amount', () => {
    const { taxInclusiveAmount: _inclusive, ...noInclusive } = validTotal;
    return decode.fail(noInclusive, 'Missing key\n  at ["taxInclusiveAmount"]');
  });

  it('should reject a total without a line extension amount', () => {
    const { lineExtensionAmount: _line, ...noLine } = validTotal;
    return decode.fail(noLine, 'Missing key\n  at ["lineExtensionAmount"]');
  });
});
