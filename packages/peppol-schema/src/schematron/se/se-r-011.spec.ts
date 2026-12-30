/**
 * @description Unit tests for SE-R-011 (no 50/56 payment means codes).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateSeR011 } from './se-r-011.ts';

function asSwedish(document: PeppolDocument): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: {
      party: {
        ...document.accountingSupplierParty.party,
        partyTaxSchemes: [{ companyId: 'SE556123456701', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingSupplierParty.party.postalAddress, countryCode: { identificationCode: 'SE' } },
      },
    },
    accountingCustomerParty: {
      party: {
        ...document.accountingCustomerParty.party,
        partyTaxSchemes: [{ companyId: 'SE556123456701', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingCustomerParty.party.postalAddress, countryCode: { identificationCode: 'SE' } },
      },
    },
  } as unknown as PeppolDocument;
}

describe('SE-R-011 (no 50/56 payment means codes)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateSeR011(document);
    })
  );

  it.effect(
    'fails when a Swedish document uses payment means code 50',
    Effect.fn(function* () {
      const document = asSwedish(yield* Effect.promise(() => decodeBaseExample()));
      const altered = { ...document, paymentMeans: [{ paymentMeansCode: { code: '50' } }] } as unknown as PeppolDocument;
      const result = yield* validateSeR011(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
