// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolInvoiceResponseStatusReasonCode } from './peppol-invoice-response-status-reason-code-schema.ts';

describe('PeppolInvoiceResponseStatusReasonCode', () => {
  const testSchema = new TestSchema.Asserts(PeppolInvoiceResponseStatusReasonCode);
  const decode = testSchema.decoding();

  it('should decode an operation status action code', () => decode.succeed({ value: 'NOA', listId: 'OPStatusAction' }));

  it('should decode an operation status reason code', () => decode.succeed({ value: 'NON', listId: 'OPStatusReason' }));

  it('should reject an action code tagged as a reason code', () =>
    decode.fail(
      { value: 'NOA', listId: 'OPStatusReason' },
      'Expected "NON" | "REF" | "LEG" | "REC" | "QUA" | "DEL" | "PRI" | "QTY" | "ITM" | "PAY" | "UNR" | "FIN" | "PPD" | "OTH"\n  at ["value"]'
    ));

  it('should reject an unknown action code', () =>
    decode.fail({ value: 'ZZZ', listId: 'OPStatusAction' }, 'Expected "NOA" | "PIN" | "NIN" | "CNF" | "CNP" | "CNA" | "OTH"\n  at ["value"]'));

  it('should reject a status reason code without a list id', () =>
    decode.fail({ value: 'NOA' }, 'Expected { readonly "listId": "OPStatusAction", ... } | { readonly "listId": "OPStatusReason", ... }'));

  it('should reject a status reason code without a value', () => decode.fail({ listId: 'OPStatusAction' }, 'Missing key\n  at ["value"]'));
});
