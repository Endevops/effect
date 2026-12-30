/**
 * @description Unit tests for GR-R-010 (buyer endpoint TIN).
 */

import { describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateGrR010 } from './gr-r-010.ts';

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

describe('GR-R-010 (buyer endpoint TIN)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateGrR010(document);
    })
  );

  it.effect(
    'passes when a Greek buyer endpoint is a valid TIN with scheme 9933',
    Effect.fn(function* () {
      const document = asGreek(yield* Effect.promise(() => decodeBaseExample()));
      const altered = {
        ...document,
        accountingCustomerParty: { party: { ...document.accountingCustomerParty.party, endpointId: { id: '094259216', schemeId: '9933' } } },
      } as unknown as PeppolDocument;
      yield* validateGrR010(altered);
    })
  );
});
