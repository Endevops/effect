import * as DateTime from 'effect/DateTime';
// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import type { PeppolInvoiceResponseDocumentActualResponseWithStatus } from './peppol-invoice-response-document-actual-response-schema.ts';

import { PeppolInvoiceResponseDocumentActualResponse } from './peppol-invoice-response-document-actual-response-schema.ts';

describe('PeppolInvoiceResponseDocumentActualResponse', () => {
  const testSchema = new TestSchema.Asserts(PeppolInvoiceResponseDocumentActualResponse);
  const decode = testSchema.decoding();

  it('should decode a response code that requires clarification with a status', () =>
    decode.succeed({ responseCode: 'RE', effectiveDate: '2018-09-24', status: [{ statusReason: 'VAT Reference not found' }] }, {
      responseCode: 'RE',
      effectiveDate: DateTime.makeUnsafe('2018-09-24'),
      status: [{ statusReason: 'VAT Reference not found' }],
    } as unknown as PeppolInvoiceResponseDocumentActualResponseWithStatus));

  it('should decode a response code that does not require clarification without a status', () => decode.succeed({ responseCode: 'AP' }));

  it('should decode a response code that does not require clarification with an optional status', () =>
    decode.succeed({ responseCode: 'AB', status: [{ statusReason: 'Accepted with warnings' }] }));

  it('should reject a response code that requires clarification without a status', () =>
    decode.fail({ responseCode: 'RE' }, 'Missing key\n  at ["status"]\nExpected "AB" | "AP" | "IP" | "PD"\n  at ["responseCode"]'));

  it('should reject a response code that requires clarification with an empty status', () =>
    decode.fail(
      { responseCode: 'RE', status: [] },
      'Expected a value with a length of at least 1\n  at ["status"]\nExpected "AB" | "AP" | "IP" | "PD"\n  at ["responseCode"]'
    ));

  it('should reject an unknown response code', () =>
    decode.fail(
      { responseCode: 'ZZ' },
      'Expected "UQ" | "RE" | "CA"\n  at ["responseCode"]\nExpected "AB" | "AP" | "IP" | "PD"\n  at ["responseCode"]'
    ));

  it('should reject an invalid effective date', () =>
    decode.fail(
      { responseCode: 'AP', effectiveDate: 'not-a-date' },
      'Expected "UQ" | "RE" | "CA"\n  at ["responseCode"]\nExpected a string matching the RegExp ^\\d{4}-\\d{2}-\\d{2}Z?$\n  at ["effectiveDate"]'
    ));
});
