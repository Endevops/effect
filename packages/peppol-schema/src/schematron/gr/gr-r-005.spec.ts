/**
 * @description Unit tests for GR-R-005 (Greek supplier buyer name).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateGrR005 } from './gr-r-005.ts';

function withCountry(
  document: PeppolDocument,
  supplierCountry: string,
  customerCountry: string,
  supplierVatPrefix = `${supplierCountry}VAT123456789`,
  customerVatPrefix = `${customerCountry}VAT123456789`
): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: {
      party: {
        ...document.accountingSupplierParty.party,
        partyTaxSchemes: [{ companyId: supplierVatPrefix, taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingSupplierParty.party.postalAddress, countryCode: { identificationCode: supplierCountry } },
      },
    },
    accountingCustomerParty: {
      party: {
        ...document.accountingCustomerParty.party,
        partyTaxSchemes: [{ companyId: customerVatPrefix, taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingCustomerParty.party.postalAddress, countryCode: { identificationCode: customerCountry } },
      },
    },
  } as unknown as PeppolDocument;
}

describe('GR-R-005 (Greek supplier buyer name)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateGrR005(document);
    })
  );

  it.effect(
    'fails when a Greek supplier has no buyer party name',
    Effect.fn(function* () {
      const document = withCountry(yield* Effect.promise(() => decodeBaseExample()), 'GR', 'BE');
      const altered = {
        ...document,
        accountingCustomerParty: { party: { ...document.accountingCustomerParty.party, partyName: undefined } },
      } as unknown as PeppolDocument;
      const result = yield* validateGrR005(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
