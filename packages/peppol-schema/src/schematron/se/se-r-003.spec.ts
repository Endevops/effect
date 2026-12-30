/**
 * @description Unit tests for SE-R-003 (Swedish organisation numbers).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateSeR003 } from './se-r-003.ts';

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

describe('SE-R-003 (Swedish organisation numbers)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateSeR003(document);
    })
  );

  it.effect(
    'fails when a Swedish supplier has a non-numeric organisation number',
    Effect.fn(function* () {
      const document = withSupplierCountry(yield* Effect.promise(() => decodeBaseExample()), 'SE');
      const altered = {
        ...document,
        accountingSupplierParty: {
          party: {
            ...document.accountingSupplierParty.party,
            partyLegalEntity: { ...document.accountingSupplierParty.party.partyLegalEntity, companyId: { id: 'ABC', schemeId: '0007' } },
          },
        },
      } as unknown as PeppolDocument;
      const result = yield* validateSeR003(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
