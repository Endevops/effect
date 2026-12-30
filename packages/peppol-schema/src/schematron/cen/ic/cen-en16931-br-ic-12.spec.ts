/**
 * @description Unit tests for CEN-EN16931-BR-IC-12.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931BrIc12 } from './cen-en16931-br-ic-12.ts';

describe('CEN-EN16931-BR-IC-12', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931BrIc12(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.taxTotals![0]!.taxSubtotals![0]!.taxCategory = { ...mutable.taxTotals![0]!.taxSubtotals![0]!.taxCategory, id: 'K', percent: undefined };
      mutable.delivery!.deliveryLocation!.address!.countryCode!.identificationCode = '';
      const result = yield* validateCenEn16931BrIc12(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
