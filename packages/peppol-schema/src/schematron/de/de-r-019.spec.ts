/**
 * @description Unit tests for DE-R-019 (IBAN for code 58).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateDeR019 } from './de-r-019.ts';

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

describe('DE-R-019 (IBAN for code 58)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateDeR019(document);
    })
  );

  it.effect(
    'fails when a German document uses code 58 with an invalid IBAN',
    Effect.fn(function* () {
      const document = asGerman(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        paymentMeans: [{ paymentMeansCode: { code: '58' }, payeeFinancialAccount: { id: 'NOT-AN-IBAN' } }],
      } as unknown as PeppolDocument;
      const result = yield* validateDeR019(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
