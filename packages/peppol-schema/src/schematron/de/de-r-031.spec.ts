/**
 * @description Unit tests for DE-R-031 (direct debit requires debited account id).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateDeR031 } from './de-r-031.ts';

function asGerman(document: PeppolDocument): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: {
      party: {
        ...document.accountingSupplierParty.party,
        postalAddress: { ...document.accountingSupplierParty.party.postalAddress, countryCode: { identificationCode: 'DE' } },
      },
    },
    accountingCustomerParty: {
      party: {
        ...document.accountingCustomerParty.party,
        postalAddress: { ...document.accountingCustomerParty.party.postalAddress, countryCode: { identificationCode: 'DE' } },
      },
    },
  } as unknown as PeppolDocument;
}

describe('DE-R-031 (direct debit requires debited account id)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateDeR031(document);
    })
  );

  it.effect(
    'fails when a German document has a payment mandate without a debited account id',
    Effect.fn(function* () {
      const document = asGerman(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        paymentMeans: [{ paymentMeansCode: { code: '59' }, paymentMandate: { id: 'MANDATE-1', payerFinancialAccountId: undefined } }],
      } as unknown as PeppolDocument;
      const result = yield* validateDeR031(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
