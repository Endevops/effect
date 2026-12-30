/**
 * @description Unit tests for PEPPOL-EN16931-CL002 (allowance reason code).
 */

import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { decodeBaseExample } from '#/test/test-utils.ts';

import { validatePeppolEn16931CL002 } from './peppol-en16931-cl002.ts';

describe('PEPPOL-EN16931-CL002 (allowance reason code)', () => {
  it.effect(
    'passes on the base example',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      yield* validatePeppolEn16931CL002(document);
    })
  );

  it.effect(
    'fails for an unsupported allowance reason code',
    Effect.fn(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const altered = {
        ...document,
        allowanceCharges: [{ amount: { currencyId: 'EUR', value: 10 }, chargeIndicator: false, allowanceChargeReasonCode: '9999' }],
      } as unknown as PeppolDocument;
      const result = yield* validatePeppolEn16931CL002(altered).pipe(Effect.result);
      assert(Result.isFailure(result));
    })
  );
});
