/**
 * @description Unit tests for PEPPOL-EN16931-R055 (same operational sign for VAT amounts).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolEn16931R055 } from './peppol-en16931-r055.ts';

describe('PEPPOL-EN16931-R055 (same operational sign for VAT amounts)', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolEn16931R055(document);
    })
  );

  it.effect(
    'fails when the document currency and tax currency amounts have different signs',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const altered = {
        ...document,
        taxCurrencyCode: 'USD',
        taxTotals: [
          { taxAmount: { currencyId: 'EUR', value: 100 }, taxSubtotals: [] },
          { taxAmount: { currencyId: 'USD', value: -100 }, taxSubtotals: [] },
        ],
      } as unknown as PeppolDocument;
      const result = yield* validatePeppolEn16931R055(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
