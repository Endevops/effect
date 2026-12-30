/**
 * @description Unit tests for DK-R-008 (giro payment id and account).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateDkR008 } from './dk-r-008.ts';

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

describe('DK-R-008 (giro payment id and account)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateDkR008(document);
    })
  );

  it.effect(
    'fails when a Danish document uses code 50 with a wrong payment id prefix',
    Effect.fn(function* () {
      const document = asDanish(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        paymentMeans: [{ paymentMeansCode: { code: '50' }, paymentId: '99#123', payeeFinancialAccount: { id: '1234567' } }],
      } as unknown as PeppolDocument;
      const result = yield* validateDkR008(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect(
    'passes when a Danish document uses code 50 with a valid payment id',
    Effect.fn(function* () {
      const document = asDanish(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        paymentMeans: [{ paymentMeansCode: { code: '50' }, paymentId: '01#123', payeeFinancialAccount: { id: '1234567' } }],
      } as unknown as PeppolDocument;
      yield* validateDkR008(altered);
    })
  );
});
