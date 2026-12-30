/**
 * @description Unit tests for CEN-EN16931-BR-56.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931Br56 } from './cen-en16931-br-56.ts';

describe('CEN-EN16931-BR-56', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931Br56(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.taxRepresentativeParty = {
        name: 'Rep',
        postalAddress: mutable.accountingSupplierParty!.party!.postalAddress,
        partyTaxScheme: { companyId: '', taxSchemeId: { id: 'VAT' } },
      } as unknown as MutablePeppolDocument['taxRepresentativeParty'];
      const result = yield* validateCenEn16931Br56(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
