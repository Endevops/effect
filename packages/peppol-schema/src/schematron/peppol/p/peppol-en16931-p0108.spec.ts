/**
 * @description Unit tests for PEPPOL-EN16931-P0108 (tax category E for VATEX-EU-D).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolEn16931P0108 } from './peppol-en16931-p0108.ts';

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

describe('PEPPOL-EN16931-P0108 (tax category E for VATEX-EU-D)', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolEn16931P0108(document);
    })
  );

  it.effect(
    'fails when VATEX-EU-D is paired with a non-E category',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => withExemptionReason('VATEX-EU-D', 'S'));
      const result = yield* validatePeppolEn16931P0108(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );

  it.effect(
    'passes when no VATEX-EU-D exemption reason is used',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolEn16931P0108(document);
    })
  );

  it.effect(
    'passes when VATEX-EU-D is paired with category E',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => withExemptionReason('VATEX-EU-D', 'E'));
      yield* validatePeppolEn16931P0108(document);
    })
  );
});
