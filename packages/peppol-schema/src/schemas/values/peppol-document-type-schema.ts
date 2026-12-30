import * as Array from 'effect/Array';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

import type { DocumentTypesTableKeys } from '#/values/document-type.generated.ts';

import { documentTypesTable, documentTypesTableKeys } from '#/values/document-type.generated.ts';

const isTableKey = (key: string): key is DocumentTypesTableKeys => Array.some(documentTypesTableKeys, value => value === key);

/**
 * @description A full PEPPOL document type identifier in `<scheme>::<value>` form. The scheme prefix and value must both be known.
 *
 * @see {@link documentTypesTable}
 */
export const PeppolDocumentType = /*@__PURE__*/ Schema.TemplateLiteral([Schema.Literals(documentTypesTableKeys), Schema.Literal('::'), Schema.String])
  .check(
    /*@__PURE__*/ Schema.makeFilter((val: string) => {
      const [prefix, ...suffix] = String.split(val, '::');
      if (Predicate.isNullish(prefix) || !isTableKey(prefix)) return false;
      const info = documentTypesTable[prefix];
      return Predicate.isNotNullish(info) && Array.some(info, v => v === Array.join(suffix, '::'));
    })
  )
  .pipe(Schema.toStandardSchemaV1);

/**
 * @description Decoded form of {@link PeppolDocumentType}.
 */
export type PeppolDocumentType = typeof PeppolDocumentType.Type;
