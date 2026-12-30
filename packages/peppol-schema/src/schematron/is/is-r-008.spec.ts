/**
 * @description Unit tests for IS-R-008 (EINDAGI id is YYYY-MM-DD).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateIsR008 } from './is-r-008.ts';

function asIcelandic(document: PeppolDocument): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: {
      party: {
        ...document.accountingSupplierParty.party,
        partyTaxSchemes: [{ companyId: 'IS123456789', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingSupplierParty.party.postalAddress, countryCode: { identificationCode: 'IS' } },
      },
    },
    accountingCustomerParty: {
      party: {
        ...document.accountingCustomerParty.party,
        partyTaxSchemes: [{ companyId: 'IS987654321', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingCustomerParty.party.postalAddress, countryCode: { identificationCode: 'IS' } },
      },
    },
  } as unknown as PeppolDocument;
}

describe('IS-R-008 (EINDAGI id is YYYY-MM-DD)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateIsR008(document);
    })
  );

  it.effect(
    'fails when an Icelandic EINDAGI id is not a date',
    Effect.fn(function* () {
      const document = asIcelandic(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        additionalDocumentReferences: [{ id: { id: 'not-a-date' }, documentDescription: 'EINDAGI' }],
      } as unknown as PeppolDocument;
      const result = yield* validateIsR008(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect(
    'passes when an Icelandic EINDAGI id is a valid date',
    Effect.fn(function* () {
      const document = asIcelandic(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        additionalDocumentReferences: [{ id: { id: '2024-01-15' }, documentDescription: 'EINDAGI' }],
      } as unknown as PeppolDocument;
      yield* validateIsR008(altered);
    })
  );
});
