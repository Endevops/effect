/**
 * @description Unit tests for SE-R-006 (standard VAT rate).
 */

import { assert, describe, expect, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateSeR006 } from './se-r-006.ts';

function asSwedish(document: PeppolDocument): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: {
      party: {
        ...document.accountingSupplierParty.party,
        partyTaxSchemes: [{ companyId: 'SE556123456701', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingSupplierParty.party.postalAddress, countryCode: { identificationCode: 'SE' } },
      },
    },
    accountingCustomerParty: {
      party: {
        ...document.accountingCustomerParty.party,
        partyTaxSchemes: [{ companyId: 'SE556123456701', taxSchemeId: { id: 'VAT' } }],
        postalAddress: { ...document.accountingCustomerParty.party.postalAddress, countryCode: { identificationCode: 'SE' } },
      },
    },
  } as unknown as PeppolDocument;
}

describe('SE-R-006 (standard VAT rate)', () => {
  it.effect(
    'passes when not applicable',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateSeR006(document);
    })
  );

  it.effect(
    'fails when a Swedish supplier uses an unsupported VAT rate',
    Effect.fn(function* () {
      const document = asSwedish(yield* Effect.promise(() => decodeBaseExample()));
      const lines = (document as unknown as MutablePeppolDocument).invoiceLines!;
      const line = lines[0];
      if (line === undefined) {
        expect.unreachable('base example has no invoice line');
      }
      const altered = {
        ...document,
        invoiceLines: [
          { ...line, item: { ...line.item!, classifiedTaxCategory: { ...line.item!.classifiedTaxCategory, percent: 17 } } },
          ...lines.slice(1),
        ],
      } as unknown as PeppolDocument;
      const result = yield* validateSeR006(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect(
    'passes when a Swedish supplier uses a standard VAT rate',
    Effect.fn(function* () {
      const document = asSwedish(yield* Effect.promise(() => decodeBaseExample()));
      const lines = (document as unknown as MutablePeppolDocument).invoiceLines!;
      const line = lines[0];
      if (line === undefined) {
        expect.unreachable('base example has no invoice line');
      }
      const altered = {
        ...document,
        invoiceLines: [
          { ...line, item: { ...line.item!, classifiedTaxCategory: { ...line.item!.classifiedTaxCategory, percent: 25 } } },
          ...lines.slice(1),
        ],
      } as unknown as PeppolDocument;
      yield* validateSeR006(altered);
    })
  );
});
