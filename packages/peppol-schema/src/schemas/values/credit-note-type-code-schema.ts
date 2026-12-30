import * as Schema from 'effect/Schema';

import { creditNoteTypeCodesKeys } from '#/values/credit-notes-type-codes.generated.ts';

/**
 * @description A credit note type code from the PEPPOL subset of UNCL 1001 (credit note).
 *
 * @example
 *   ```ts
 *   '81';
 *   ```;
 *
 * @see https://docs.peppol.eu/poacc/billing/3.0/codelist/UNCL1001-cn/
 * @see {@link creditNoteTypeCodesKeys}
 */
export const PeppolCreditNoteTypeCode = /*@__PURE__*/ Schema.Literals(creditNoteTypeCodesKeys).pipe(Schema.toStandardSchemaV1);

/**
 * @description Decoded form of {@link PeppolCreditNoteTypeCode}.
 */
export type PeppolCreditNoteTypeCode = typeof PeppolCreditNoteTypeCode.Type;
