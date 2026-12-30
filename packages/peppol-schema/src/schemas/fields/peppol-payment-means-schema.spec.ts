// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as DateTime from 'effect/DateTime';
import { describe, it } from 'vite-plus/test';

import { decoding } from '#/test/schema-asserts.ts';

import { PeppolPaymentMeans } from './peppol-payment-means-schema.ts';

describe('PeppolPaymentMeans', () => {
  const decode = decoding(PeppolPaymentMeans);

  it('should parse a payment means code', () => decode.succeed({ paymentMeansCode: { code: '30' } }));

  it('should parse with all optional groups', () =>
    decode.succeed(
      {
        cardAccount: { holderName: 'John', networkId: 'VISA', primaryAccountNumberId: '1234' },
        payeeFinancialAccount: { financialInstitutionBranch: { id: '9998' }, id: 'IBAN123', name: 'Seller' },
        paymentDueDate: '2024-02-15',
        paymentId: '432948234234234',
        paymentMandate: { id: 'm1', payerFinancialAccountId: { id: '12345676543' } },
        paymentMeansCode: { code: '30', name: 'Credit transfer' },
      },
      {
        cardAccount: { holderName: 'John', networkId: 'VISA', primaryAccountNumberId: '1234' },
        payeeFinancialAccount: { financialInstitutionBranch: { id: '9998' }, id: 'IBAN123', name: 'Seller' },
        paymentDueDate: DateTime.makeUnsafe('2024-02-15'),
        paymentId: '432948234234234',
        paymentMandate: { id: 'm1', payerFinancialAccountId: { id: '12345676543' } },
        paymentMeansCode: { code: '30', name: 'Credit transfer' },
      }
    ));

  it('should reject a missing paymentMeansCode', () => decode.fail({}, 'Missing key\n  at ["paymentMeansCode"]'));

  it('should reject a missing payment means code', () => decode.fail({ paymentMeansCode: {} }, 'Missing key\n  at ["paymentMeansCode"]["code"]'));

  it('should reject an invalid payment due date', () =>
    decode.fail(
      { paymentMeansCode: { code: '30' }, paymentDueDate: 'nope' },
      'Expected a string matching the RegExp ^\\d{4}-\\d{2}-\\d{2}Z?$\n  at ["paymentDueDate"]'
    ));

  it('should reject a card account without a networkId', () =>
    decode.fail({ paymentMeansCode: { code: '30' }, cardAccount: {} }, 'Missing key\n  at ["cardAccount"]["primaryAccountNumberId"]'));
});
