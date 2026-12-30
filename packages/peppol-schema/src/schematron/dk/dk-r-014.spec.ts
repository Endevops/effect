/**
 * @description Unit tests for DK-R-014 (schemeID 0184 for Danish suppliers).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateDkR014 } from './dk-r-014.ts';

function withSupplierCountry(document: PeppolDocument, country: string, vatPrefix?: string): PeppolDocument {
  const vat = vatPrefix ?? `${country}VAT123456789`;
  return {
    ...document,
    accountingSupplierParty: {
      party: {
        ...document.accountingSupplierParty.party,
        postalAddress: { ...document.accountingSupplierParty.party.postalAddress, countryCode: { identificationCode: country } },
        partyTaxSchemes: [{ companyId: vat, taxSchemeId: { id: 'VAT' } }],
      },
    },
  } as unknown as PeppolDocument;
}

describe('DK-R-014 (schemeID 0184 for Danish suppliers)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateDkR014(document);
    })
  );

  it.effect(
    'fails when a Danish supplier uses a wrong schemeID',
    Effect.fn(function* () {
      const document = withSupplierCountry(yield* Effect.promise(() => decodeBaseExample()), 'DK');
      const altered = {
        ...document,
        accountingSupplierParty: {
          party: {
            ...document.accountingSupplierParty.party,
            partyLegalEntity: { ...document.accountingSupplierParty.party.partyLegalEntity, companyId: { id: '12345678', schemeId: '0190' } },
          },
        },
      } as unknown as PeppolDocument;
      const result = yield* validateDkR014(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
