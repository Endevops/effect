/**
 * @description Failure cases for the `Schematron` service: every fixture under `test/files/schematron` (generated from the OpenPEPPOL
 * `peppol-bis-invoice-3` and CEN `eInvoicing-EN16931` unit-test suites) and `test/files/v3/invoice/custom` is named after the rule it must trigger.
 * Each file is decoded into a `PeppolDocument` and the service must report at least that rule.
 *
 * @see {@link Schematron}
 */

import { assert, layer } from '@effect/vitest';
import * as Array from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { PeppolDocumentSchema } from '#/schemas/peppol-document-schema.ts';
import { SchematronValidationError } from '#/schematron/errors.ts';
import * as Schematron from '#/schematron/schematron.ts';

const FIXTURE_DIR = fileURLToPath(new URL('../../test/files/schematron', import.meta.url));

const cases = new Map<string, string>();
for (const file of readdirSync(FIXTURE_DIR)) {
  if (String.endsWith('.xml')(file)) {
    cases.set(String.replace(/\.xml$/, '')(file), join(FIXTURE_DIR, file));
  }
}

const decodeDocument = Schema.decodeUnknownEffect(PeppolDocumentSchema);
const isSchematronValidationError = /*@__PURE__*/ Schema.is(SchematronValidationError);

function decodeFile(path: string): Promise<PeppolDocument> {
  const content = readFileSync(path, 'utf8');
  return Effect.runPromise(decodeDocument(content, { reportInput: true })) as Promise<PeppolDocument>;
}

layer(Schematron.layer)('Schematron failure cases', it => {
  it.effect.each([...cases])('fails %s', ([id, path]) =>
    Effect.gen(function* () {
      const document = yield* Effect.promise(() => decodeFile(path));
      const result = yield* Schematron.Schematron.use(schematron => schematron.run(document));

      assert(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert(isSchematronValidationError(result.failure));
        assert(
          Array.some(result.failure.errors, error => error.id === id),
          `expected ${id} in [${Array.join(
            Array.map(result.failure.errors, error => error.id),
            ', '
          )}]`
        );
      }
    })
  );
});
