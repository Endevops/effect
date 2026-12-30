/**
 * @description Unit tests for CEN-EN16931-BR-AE-05.
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validateCenEn16931BrAe05 } from './cen-en16931-br-ae-05.ts';

describe('CEN-EN16931-BR-AE-05', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validateCenEn16931BrAe05(document);
    })
  );

  it.effect(
    'fails when the rule is violated',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.invoiceLines![0]!.item!.classifiedTaxCategory = { ...mutable.invoiceLines![0]!.item!.classifiedTaxCategory, id: 'AE', percent: 21 };
      const result = yield* validateCenEn16931BrAe05(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
