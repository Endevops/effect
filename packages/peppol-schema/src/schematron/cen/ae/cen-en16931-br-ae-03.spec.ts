/**
 * @description Unit tests for CEN-EN16931-BR-AE-03.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931BrAe03 } from './cen-en16931-br-ae-03.ts';

describe('CEN-EN16931-BR-AE-03', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931BrAe03(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.allowanceCharges = [
        {
          allowanceChargeReason: undefined,
          allowanceChargeReasonCode: undefined,
          amount: { currencyId: 'EUR', value: 10 },
          baseAmount: undefined,
          chargeIndicator: false,
          taxCategory: { id: 'AE', percent: 0, taxSchemeId: { id: 'VAT' } },
        },
      ];
      mutable.accountingSupplierParty!.party!.partyTaxSchemes = undefined;
      mutable.taxRepresentativeParty = undefined;
      mutable.accountingCustomerParty!.party!.partyTaxSchemes = undefined;
      mutable.accountingCustomerParty!.party!.partyLegalEntity!.companyId = undefined;
      const result = yield* validateCenEn16931BrAe03(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
