/**
 * @description Test helper that decodes a real XML fixture into a `PeppolDocument` so tests can build on a structurally valid document.
 *
 * @effect-diagnostics nodeBuiltinImport:off
 */

import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';

import { PeppolDocumentSchema } from '#/schemas/peppol-document-schema.ts';

const BASE_EXAMPLE = '#/test/files/v3/invoice/base-example.xml';

export function decodeBaseExample(): Promise<PeppolDocument> {
  return decodeFixture(BASE_EXAMPLE);
}

export const fixtures = {
  allowance: '#/test/files/v3/invoice/Allowance-example.xml',
  creditNote: '#/test/files/v3/credit-note/base-creditnote-correction.xml',
  negative: '#/test/files/v3/invoice/base-negative-inv-correction.xml',
  vatCategoryE: '#/test/files/v3/invoice/vat-category-E.xml',
  vatCategoryO: '#/test/files/v3/invoice/vat-category-O.xml',
} as const;

const decodeDocument = Schema.decodeUnknownEffect(PeppolDocumentSchema, { reportInput: true });

const isPeppolDocument = (document: (typeof PeppolDocumentSchema)['Type']): document is PeppolDocument =>
  'invoiceLines' in document || 'creditNoteLines' in document;

export function decodeFixture(filename: string): Promise<PeppolDocument> {
  return Effect.runPromise(
    Effect.gen(function* () {
      const content: unknown = yield* Effect.promise(() => import(`${filename}?raw`).then(module => module.default));
      const decoded = yield* decodeDocument(content);
      if (!isPeppolDocument(decoded)) return yield* Effect.die(new Error(`Expected an invoice or credit note in ${filename}`));
      return decoded;
    })
  );
}
