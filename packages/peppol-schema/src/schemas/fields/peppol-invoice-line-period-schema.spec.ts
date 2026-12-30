import * as DateTime from 'effect/DateTime';
// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolInvoiceLinePeriod } from './peppol-invoice-line-period-schema.ts';

describe('PeppolInvoiceLinePeriod', () => {
  const testSchema = new TestSchema.Asserts(PeppolInvoiceLinePeriod);
  const decode = testSchema.decoding();

  it('should parse an empty invoice line period', () => decode.succeed({}));

  it('should parse an invoice line period with dates', () =>
    decode.succeed({ startDate: '2017-10-01', endDate: '2017-10-31' }, {
      startDate: DateTime.makeUnsafe('2017-10-01'),
      endDate: DateTime.makeUnsafe('2017-10-31'),
    } as PeppolInvoiceLinePeriod));

  it('should reject an invalid start date', () =>
    decode.fail({ startDate: '2017/10/01' }, 'Expected a string matching the RegExp ^\\d{4}-\\d{2}-\\d{2}Z?$\n  at ["startDate"]'));
});
