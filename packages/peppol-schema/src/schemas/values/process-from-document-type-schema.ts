import * as Array from 'effect/Array';
import * as Function from 'effect/Function';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

import type { PeppolDocumentType } from '#/schemas/values/peppol-document-type-schema.ts';

import { PeppolProcess } from '#/schemas/values/peppol-process-schema.ts';
import { documentTypesProcessIds, documentTypesTableKeys } from '#/values/document-type.generated.ts';

/**
 * @description Validates a business process identifier (`<scheme>::<value>`) against the processes allowed for a given document type.
 *
 * @param documentType - The PEPPOL document type scheme whose allowed processes should be used.
 * @param error - The custom error message to use when validation fails. Defaults to `'invalid process type for document type'`.
 *
 * @returns An Effect schema that matches only processes allowed for the given document type.
 *
 * @see {@link PeppolProcess}
 * @see {@link documentTypesProcessIds}
 */
const isDocumentType = (value: unknown): value is PeppolDocumentType =>
  typeof value === 'string' && Array.some(documentTypesTableKeys, key => String.startsWith(value, `${key}::`));

const make = (documentType: PeppolDocumentType, error = 'invalid process type for document type') => {
  const allowed = documentTypesProcessIds[documentType];
  if (allowed === undefined) {
    return PeppolProcess;
  }
  const values = Array.map(allowed, p => `${p.scheme}::${p.value}`);
  return Schema.String.check(Schema.makeFilter((val: string) => values.includes(val))).annotate({ message: error });
};

export const processFromDocumentTypeSchema: {
  (documentType: PeppolDocumentType, error?: string): ReturnType<typeof make>;
  (error?: string): (documentType: PeppolDocumentType) => ReturnType<typeof make>;
} = /*@__PURE__*/ Function.dual(args => args.length >= 2 || isDocumentType(args[0]), make);
