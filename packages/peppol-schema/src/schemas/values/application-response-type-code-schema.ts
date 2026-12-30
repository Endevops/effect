import * as Schema from 'effect/Schema';

import { applicationResponseTypeCodesKeys } from '#/values/application-response-type-codes.generated.ts';

/**
 * @description An application response type code from the PEPPOL subset of UNCL 4343.
 *
 * @example
 *   ```ts
 *   'AB';
 *   ```;
 *
 * @see https://docs.peppol.eu/poacc/billing/3.0/codelist/UNCL4343/
 * @see {@link applicationResponseTypeCodesKeys}
 */
export const PeppolApplicationResponseTypeCode = /*@__PURE__*/ Schema.Literals(applicationResponseTypeCodesKeys).pipe(Schema.toStandardSchemaV1);

/**
 * @description Decoded form of {@link PeppolApplicationResponseTypeCode}.
 */
export type PeppolApplicationResponseTypeCode = typeof PeppolApplicationResponseTypeCode.Type;
