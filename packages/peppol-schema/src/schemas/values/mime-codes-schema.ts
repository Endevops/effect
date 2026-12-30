import * as Schema from 'effect/Schema';

import { mimeCodesKeys } from '#/values/mime-codes.generated.ts';

/**
 * @description A MIME media type from the PEPPOL MIME code list.
 *
 * @example
 *   ```ts
 *   'text/csv';
 *   ```;
 *
 * @validations
 * - PEPPOL-EN16931-CL001: Attachment (MIME) type MUST come from the allowed list.
 *
 * @see https://docs.peppol.eu/poacc/billing/3.0/codelist/MimeCode/
 * @see {@link mimeCodesKeys}
 */
export const PeppolMimeCode = /*@__PURE__*/ Schema.Literals(mimeCodesKeys).pipe(
  /*@__PURE__*/ Schema.brand('PeppolMimeCode'),
  /*@__PURE__*/ Schema.annotate({ documentation: 'PEPPOL-EN16931-CL001: Mime code must be according to subset of IANA code list.' }),
  Schema.toStandardSchemaV1
);

/**
 * @description Decoded form of {@link PeppolMimeCode}.
 */
export type PeppolMimeCode = typeof PeppolMimeCode.Type;
