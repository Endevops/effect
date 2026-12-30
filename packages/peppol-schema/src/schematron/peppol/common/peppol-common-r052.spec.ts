/**
 * @description Unit tests for PEPPOL-COMMON-R052 (Danish chamber of commerce, scheme 0096).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolCommonR052 } from './peppol-common-r052.ts';

function withEndpointId(document: PeppolDocument, schemeId: string, id: string): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: { party: { ...document.accountingSupplierParty.party, endpointId: { id, schemeId } } },
  } as unknown as PeppolDocument;
}

describe('PEPPOL-COMMON-R052 (Danish chamber of commerce, scheme 0096)', () => {
  it.effect(
    'passes when no identifier uses the checked scheme',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolCommonR052(document);
    })
  );

  it.effect(
    'passes for a valid 10-digit number',
    Effect.fn(function* () {
      const document = withEndpointId(yield* Effect.promise(() => decodeBaseExample()), '0096', '1234567890');
      yield* validatePeppolCommonR052(document);
    })
  );

  it.effect(
    'fails for an invalid number',
    Effect.fn(function* () {
      const document = withEndpointId(yield* Effect.promise(() => decodeBaseExample()), '0096', '123');
      const result = yield* validatePeppolCommonR052(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
