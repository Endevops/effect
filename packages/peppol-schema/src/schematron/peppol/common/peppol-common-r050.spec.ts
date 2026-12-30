/**
 * @description Unit tests for PEPPOL-COMMON-R050 (Australian ABN, scheme 0151).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolCommonR050 } from './peppol-common-r050.ts';

function withEndpointId(document: PeppolDocument, schemeId: string, id: string): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: { party: { ...document.accountingSupplierParty.party, endpointId: { id, schemeId } } },
  } as unknown as PeppolDocument;
}

describe('PEPPOL-COMMON-R050 (Australian ABN, scheme 0151)', () => {
  it.effect(
    'passes when no identifier uses the checked scheme',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolCommonR050(document);
    })
  );

  it.effect(
    'passes for a valid ABN',
    Effect.fn(function* () {
      const document = withEndpointId(yield* Effect.promise(() => decodeBaseExample()), '0151', '51824753556');
      yield* validatePeppolCommonR050(document);
    })
  );

  it.effect(
    'fails for an invalid ABN',
    Effect.fn(function* () {
      const document = withEndpointId(yield* Effect.promise(() => decodeBaseExample()), '0151', '12345678901');
      const result = yield* validatePeppolCommonR050(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
