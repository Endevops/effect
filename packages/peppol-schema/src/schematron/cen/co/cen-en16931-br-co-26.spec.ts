/**
 * @description Unit tests for CEN-EN16931-BR-CO-26.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931BrCo26 } from './cen-en16931-br-co-26.ts';

describe('CEN-EN16931-BR-CO-26', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931BrCo26(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.accountingSupplierParty!.party!.partyTaxSchemes = undefined;
      mutable.accountingSupplierParty!.party!.partyIdentification = undefined;
      mutable.accountingSupplierParty!.party!.partyLegalEntity!.companyId = undefined;
      const result = yield* validateCenEn16931BrCo26(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
