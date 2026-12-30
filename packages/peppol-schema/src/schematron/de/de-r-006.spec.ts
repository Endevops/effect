/**
 * @description Unit tests for DE-R-006 (seller contact telephone).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateDeR006 } from './de-r-006.ts';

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

describe('DE-R-006 (seller contact telephone)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateDeR006(document);
    })
  );

  it.effect(
    'fails when a German document has no seller contact telephone',
    Effect.fn(function* () {
      const document = asGerman(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        accountingSupplierParty: {
          party: { ...document.accountingSupplierParty.party, contact: { ...document.accountingSupplierParty.party.contact, telephone: undefined } },
        },
      } as unknown as PeppolDocument;
      const result = yield* validateDeR006(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
