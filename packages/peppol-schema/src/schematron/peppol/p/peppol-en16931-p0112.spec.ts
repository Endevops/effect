/**
 * @description Unit tests for PEPPOL-EN16931-P0112 (326/384 only German).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolEn16931P0112 } from './peppol-en16931-p0112.ts';

describe('PEPPOL-EN16931-P0112 (326/384 only German)', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolEn16931P0112(document);
    })
  );

  it.effect(
    'fails when invoice type 384 is used without German parties',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const altered = { ...document, invoiceTypeCode: '384' } as unknown as PeppolDocument;
      const result = yield* validatePeppolEn16931P0112(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
