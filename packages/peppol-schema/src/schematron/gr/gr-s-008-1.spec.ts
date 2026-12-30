/**
 * @description Unit tests for GR-S-008-1 (exactly one invoice url).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateGrS008_1 } from './gr-s-008-1.ts';

function asGreek(document: PeppolDocument): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: {
      party: {
        ...document.accountingSupplierParty.party,
        partyTaxSchemes: [{ companyId: 'EL094259216', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingSupplierParty.party.postalAddress, countryCode: { identificationCode: 'GR' } },
      },
    },
    accountingCustomerParty: {
      party: {
        ...document.accountingCustomerParty.party,
        partyTaxSchemes: [{ companyId: 'EL094259216', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingCustomerParty.party.postalAddress, countryCode: { identificationCode: 'GR' } },
      },
    },
  } as unknown as PeppolDocument;
}

describe('GR-S-008-1 (exactly one invoice url)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateGrS008_1(document);
    })
  );

  it.effect(
    'fails when a Greek document has two invoice urls',
    Effect.fn(function* () {
      const document = asGreek(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        additionalDocumentReferences: [
          { id: { id: 'a' }, documentDescription: '##INVOICE|URL##' },
          { id: { id: 'b' }, documentDescription: '##INVOICE|URL##' },
        ],
      } as unknown as PeppolDocument;
      const result = yield* validateGrS008_1(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
