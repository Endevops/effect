/**
 * @description Unit tests for PEPPOL-EN16931-P0111 (tax category E for VATEX-EU-J).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolEn16931P0111 } from './peppol-en16931-p0111.ts';

function withExemptionReason(code: string, id: string): Promise<PeppolDocument> {
  return decodeBaseExample().then(document => {
    const subtotal = document.taxTotals[0]?.taxSubtotals?.[0];
    if (subtotal === undefined) {
      throw new Error('base example has no tax subtotal');
    }
    return {
      ...document,
      taxTotals: [
        {
          taxAmount: document.taxTotals[0]?.taxAmount,
          taxSubtotals: [{ ...subtotal, taxCategory: { ...subtotal.taxCategory, taxExemptionReasonCode: code, id } }],
        },
      ],
    } as unknown as PeppolDocument;
  });
}

describe('PEPPOL-EN16931-P0111 (tax category E for VATEX-EU-J)', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolEn16931P0111(document);
    })
  );

  it.effect(
    'fails when VATEX-EU-J is paired with a non-E category',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => withExemptionReason('VATEX-EU-J', 'S'));
      const result = yield* validatePeppolEn16931P0111(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect(
    'passes when no VATEX-EU-J exemption reason is used',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolEn16931P0111(document);
    })
  );

  it.effect(
    'passes when VATEX-EU-J is paired with category E',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => withExemptionReason('VATEX-EU-J', 'E'));
      yield* validatePeppolEn16931P0111(document);
    })
  );
});
