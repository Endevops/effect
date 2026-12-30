/**
 * @description Unit tests for DE-R-008 (buyer city).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateDeR008 } from './de-r-008.ts';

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

describe('DE-R-008 (buyer city)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateDeR008(document);
    })
  );

  it.effect(
    'fails when a German document has no buyer city',
    Effect.fn(function* () {
      const document = asGerman(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        accountingCustomerParty: {
          party: {
            ...document.accountingCustomerParty.party,
            postalAddress: { ...document.accountingCustomerParty.party.postalAddress, cityName: undefined },
          },
        },
      } as unknown as PeppolDocument;
      const result = yield* validateDeR008(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
