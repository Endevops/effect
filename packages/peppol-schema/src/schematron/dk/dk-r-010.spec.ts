/**
 * @description Unit tests for DK-R-010 (FIK payment id and account).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateDkR010 } from './dk-r-010.ts';

function asDanish(document: PeppolDocument): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: {
      party: {
        ...document.accountingSupplierParty.party,
        partyTaxSchemes: [{ companyId: 'DK12345678', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingSupplierParty.party.postalAddress, countryCode: { identificationCode: 'DK' } },
      },
    },
    accountingCustomerParty: {
      party: {
        ...document.accountingCustomerParty.party,
        partyTaxSchemes: [{ companyId: 'DK87654321', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingCustomerParty.party.postalAddress, countryCode: { identificationCode: 'DK' } },
      },
    },
  } as unknown as PeppolDocument;
}

describe('DK-R-010 (FIK payment id and account)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateDkR010(document);
    })
  );

  it.effect(
    'fails when a Danish document uses code 93 with a wrong account length',
    Effect.fn(function* () {
      const document = asDanish(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        paymentMeans: [{ paymentMeansCode: { code: '93' }, paymentId: '71#123', payeeFinancialAccount: { id: '12345' } }],
      } as unknown as PeppolDocument;
      const result = yield* validateDkR010(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
