/**
 * @description Unit tests for GR-S-011 (Greek supplier VAT prefixed by country code).
 */

import { describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateGrS011 } from './gr-s-011.ts';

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

describe('GR-S-011 (Greek supplier VAT prefixed by country code)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateGrS011(document);
    })
  );

  it.effect(
    'passes when a Greek supplier VAT is prefixed by EL',
    Effect.fn(function* () {
      const document = asGreek(yield* Effect.promise(() => decodeBaseExample()));
      yield* validateGrS011(document);
    })
  );
});
