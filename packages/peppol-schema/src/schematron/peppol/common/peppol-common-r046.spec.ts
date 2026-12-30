/**
 * @description Unit tests for PEPPOL-COMMON-R046 (Codice Fiscale, scheme 9907).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolCommonR046 } from './peppol-common-r046.ts';

function withEndpointId(document: PeppolDocument, schemeId: string, id: string): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: { party: { ...document.accountingSupplierParty.party, endpointId: { id, schemeId } } },
  } as unknown as PeppolDocument;
}

describe('PEPPOL-COMMON-R046 (Codice Fiscale, scheme 9907)', () => {
  it.effect(
    'passes when no identifier uses the checked scheme',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolCommonR046(document);
    })
  );

  it.effect(
    'fails for an invalid CF',
    Effect.fn(function* () {
      const document = withEndpointId(yield* Effect.promise(() => decodeBaseExample()), '9907', 'ABC');
      const result = yield* validatePeppolCommonR046(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
