/**
 * @description Unit tests for IS-R-001 (invoice type 380 or 381).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateIsR001 } from './is-r-001.ts';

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

describe('IS-R-001 (invoice type 380 or 381)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateIsR001(document);
    })
  );

  it.effect(
    'fails when an Icelandic document uses an unsupported invoice type',
    Effect.fn(function* () {
      const document = asIcelandic(yield* Effect.promise(() => decodeBaseExample()));
      const altered = { ...document, invoiceTypeCode: '999' } as unknown as PeppolDocument;
      const result = yield* validateIsR001(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect(
    'passes when an Icelandic document uses invoice type 380',
    Effect.fn(function* () {
      const document = asIcelandic(yield* Effect.promise(() => decodeBaseExample()));
      const altered = { ...document, invoiceTypeCode: '380' } as unknown as PeppolDocument;
      yield* validateIsR001(altered);
    })
  );
});
