/**
 * @description Unit tests for IS-R-009 (EINDAGI requires due date).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateIsR009 } from './is-r-009.ts';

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

describe('IS-R-009 (EINDAGI requires due date)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateIsR009(document);
    })
  );

  it.effect(
    'fails when an Icelandic EINDAGI document has no due date',
    Effect.fn(function* () {
      const document = asIcelandic(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        dueDate: undefined,
        additionalDocumentReferences: [{ id: { id: '2024-01-15' }, documentDescription: 'EINDAGI' }],
      } as unknown as PeppolDocument;
      const result = yield* validateIsR009(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect(
    'passes when an Icelandic EINDAGI document has a due date',
    Effect.fn(function* () {
      const document = asIcelandic(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        additionalDocumentReferences: [{ id: { id: '2024-01-15' }, documentDescription: 'EINDAGI' }],
      } as unknown as PeppolDocument;
      yield* validateIsR009(altered);
    })
  );
});
