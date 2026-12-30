/**
 * @description Unit tests for IT-R-004 (Italian seller post code).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateItR004 } from './it-r-004.ts';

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

function asItalian(document: PeppolDocument): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: {
      party: {
        ...document.accountingSupplierParty.party,
        partyTaxSchemes: [{ companyId: 'IT123456789', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingSupplierParty.party.postalAddress, countryCode: { identificationCode: 'IT' } },
      },
    },
  } as unknown as PeppolDocument;
}

describe('IT-R-004 (Italian seller post code)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateItR004(document);
    })
  );

  it.effect(
    'fails when an Italian supplier has no post code',
    Effect.fn(function* () {
      const document = withSupplierCountry(yield* Effect.promise(() => decodeBaseExample()), 'IT');
      const altered = {
        ...document,
        accountingSupplierParty: {
          party: {
            ...document.accountingSupplierParty.party,
            postalAddress: { ...document.accountingSupplierParty.party.postalAddress, postalZone: undefined },
          },
        },
      } as unknown as PeppolDocument;
      const result = yield* validateItR004(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect(
    'passes when the supplier is not Italian',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateItR004(document);
    })
  );

  it.effect(
    'fails when an Italian supplier has no post code',
    Effect.fn(function* () {
      const document = asItalian(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        accountingSupplierParty: {
          party: {
            ...document.accountingSupplierParty.party,
            postalAddress: { ...document.accountingSupplierParty.party.postalAddress, postalZone: undefined },
          },
        },
      } as unknown as PeppolDocument;
      const result = yield* validateItR004(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect(
    'passes when an Italian supplier has a post code',
    Effect.fn(function* () {
      const document = asItalian(yield* Effect.promise(() => decodeBaseExample()));
      yield* validateItR004(document);
    })
  );
});
