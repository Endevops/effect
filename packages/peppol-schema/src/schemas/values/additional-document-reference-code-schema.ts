import * as Schema from 'effect/Schema';

import { additionalDocumentReferenceCodesKeys } from '#/values/additional-document-reference-codes.generated.ts';

/**
 * @description An additional document reference code from the PEPPOL subset of UNCL 1153 (invoiced object identifier scheme).
 *
 * @example
 *   ```ts
 *   'AAA';
 *   ```;
 *
 * @see https://docs.peppol.eu/poacc/billing/3.0/codelist/UNCL1153/
 * @see {@link additionalDocumentReferenceCodesKeys}
 */
export const PeppolAdditionalDocumentReferenceCode = /*@__PURE__*/ Schema.Literals(additionalDocumentReferenceCodesKeys).pipe(
  /*@__PURE__*/ Schema.brand('PeppolAdditionalDocumentReferenceCode'),
  Schema.toStandardSchemaV1
);

/**
 * @description Decoded form of {@link PeppolAdditionalDocumentReferenceCode}.
 */
export type PeppolAdditionalDocumentReferenceCode = typeof PeppolAdditionalDocumentReferenceCode.Type;
