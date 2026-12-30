/**
 * @description Unit tests for PEPPOL-EN16931-R008 (no empty elements).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolEn16931R008 } from './peppol-en16931-r008.ts';

describe('PEPPOL-EN16931-R008 (no empty elements)', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolEn16931R008(document);
    })
  );

  it.effect(
    'fails when the document contains an empty element',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const altered = { ...document, buyerReference: '   ' } as unknown as PeppolDocument;
      const result = yield* validatePeppolEn16931R008(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
