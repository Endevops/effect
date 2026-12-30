import * as DateTime from 'effect/DateTime';
// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolInvoicePeriod } from './peppol-invoice-period-schema.ts';

describe('PeppolInvoicePeriod', () => {
  const testSchema = new TestSchema.Asserts(PeppolInvoicePeriod);
  const decode = testSchema.decoding();

  it('should parse an empty invoice period', () => decode.succeed({}));

  it('should parse an invoice period with a description code', () =>
    decode.succeed({ startDate: '2017-10-01', endDate: '2017-10-31', descriptionCode: '35' }, {
      startDate: DateTime.makeUnsafe('2017-10-01'),
      endDate: DateTime.makeUnsafe('2017-10-31'),
      descriptionCode: '35',
    } as PeppolInvoicePeriod));

  it('should reject an invalid description code', () =>
    decode.fail({ descriptionCode: '99' }, 'Expected "3" | "35" | "432"\n  at ["descriptionCode"]'));
});
