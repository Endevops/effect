import { Array, Predicate, Schema, String } from 'effect';

import type { DocumentTypesTableKeys } from '#/values/document-type.generated.ts';

import { documentTypesTable, documentTypesTableKeys } from '#/values/document-type.generated.ts';

/**
 * @description A full PEPPOL document type identifier in `<scheme>::<value>` form. The scheme prefix and value must both be known.
 *
 * @see {@link documentTypesTable}
 */
export const PeppolDocumentType = /*@__PURE__*/ Schema.TemplateLiteral([Schema.Literals(documentTypesTableKeys), Schema.Literal('::'), Schema.String])
  .check(
    /*@__PURE__*/ Schema.makeFilter((val: string) => {
      const [prefix, ...suffix] = String.split(val, '::');
      if (Predicate.isNullish(prefix) || !documentTypesTableKeys.includes(prefix as never)) return false;
      const info = documentTypesTable[prefix as DocumentTypesTableKeys];
      return Predicate.isNotNullish(info) && Array.some(info, v => v === Array.join(suffix, '::'));
    })
  )
  .pipe(Schema.toStandardSchemaV1);

/**
 * @description Decoded form of {@link PeppolDocumentType}.
 */
export type PeppolDocumentType = typeof PeppolDocumentType.Type;
