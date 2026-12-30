import * as Schema from 'effect/Schema';

import { opStatusReasonKeys } from '#/values/op-status-reason.generated.ts';

/**
 * @description An OpenPeppol operation status reason code from the OPStatusReason codelist.
 *
 * @example
 *   ```ts
 *   'NON';
 *   ```;
 *
 * @see https://docs.peppol.eu/poacc/billing/3.0/codelist/OPStatusReason/
 * @see {@link opStatusReasonKeys}
 */
export const PeppolOpStatusReason = Schema.Literals(opStatusReasonKeys).pipe(Schema.brand('PeppolOpStatusReason'), Schema.toStandardSchemaV1);

/**
 * @description Decoded form of {@link PeppolOpStatusReason}.
 */
export type PeppolOpStatusReason = typeof PeppolOpStatusReason.Type;
