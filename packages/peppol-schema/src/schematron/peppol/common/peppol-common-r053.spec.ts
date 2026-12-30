/**
 * @description Unit tests for PEPPOL-COMMON-R053 (Danish ERSTORG, scheme 0198).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolCommonR053 } from './peppol-common-r053.ts';

function withEndpointId(document: PeppolDocument, schemeId: string, id: string): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: { party: { ...document.accountingSupplierParty.party, endpointId: { id, schemeId } } },
  } as unknown as PeppolDocument;
}

describe('PEPPOL-COMMON-R053 (Danish ERSTORG, scheme 0198)', () => {
  it.effect(
    'passes when no identifier uses the checked scheme',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolCommonR053(document);
    })
  );

  it.effect(
    'passes for a valid DK-prefixed number',
    Effect.fn(function* () {
      const document = withEndpointId(yield* Effect.promise(() => decodeBaseExample()), '0198', 'DK12345678');
      yield* validatePeppolCommonR053(document);
    })
  );

  it.effect(
    'fails for an invalid number',
    Effect.fn(function* () {
      const document = withEndpointId(yield* Effect.promise(() => decodeBaseExample()), '0198', '123');
      const result = yield* validatePeppolCommonR053(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
