import * as DateTime from 'effect/DateTime';
// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolBillingReference } from './peppol-billing-reference-schema.ts';

describe('PeppolBillingReference', () => {
  const testSchema = new TestSchema.Asserts(PeppolBillingReference);
  const decode = testSchema.decoding();

  it('should parse a billing reference with an invoice document reference', () => decode.succeed({ invoiceDocumentReference: { id: 'inv123' } }));

  it('should parse a billing reference with an issue date', () =>
    decode.succeed({ invoiceDocumentReference: { id: 'inv123', issueDate: '2017-09-15' } }, {
      invoiceDocumentReference: { id: 'inv123', issueDate: DateTime.makeUnsafe('2017-09-15') },
    } as PeppolBillingReference));

  it('should reject a billing reference without an invoice document reference', () =>
    decode.fail({}, 'Missing key\n  at ["invoiceDocumentReference"]'));

  it('should reject an invoice document reference without an id', () =>
    decode.fail({ invoiceDocumentReference: {} }, 'Missing key\n  at ["invoiceDocumentReference"]["id"]'));

  it('should reject an invalid issue date', () =>
    decode.fail(
      { invoiceDocumentReference: { id: 'inv123', issueDate: '15-09-2017' } },
      'Expected a string matching the RegExp ^\\d{4}-\\d{2}-\\d{2}Z?$\n  at ["invoiceDocumentReference"]["issueDate"]'
    ));
});
