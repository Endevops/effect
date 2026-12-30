/**
 * @description Unit tests for PEPPOL-COMMON-R041 (Norwegian org number, scheme 0192).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolCommonR041 } from './peppol-common-r041.ts';

function withEndpointId(document: PeppolDocument, schemeId: string, id: string): PeppolDocument {
  return {
    ...document,
    accountingSupplierParty: { party: { ...document.accountingSupplierParty.party, endpointId: { id, schemeId } } },
  } as unknown as PeppolDocument;
}

describe('PEPPOL-COMMON-R041 (Norwegian org number, scheme 0192)', () => {
  it.effect(
    'passes when no identifier uses the checked scheme',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolCommonR041(document);
    })
  );

  it.effect(
    'fails for an invalid Norwegian org number',
    Effect.fn(function* () {
      const document = withEndpointId(yield* Effect.promise(() => decodeBaseExample()), '0192', '123456789');
      const result = yield* validatePeppolCommonR041(document).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
