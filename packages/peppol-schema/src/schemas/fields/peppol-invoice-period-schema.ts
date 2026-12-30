import * as Schema from 'effect/Schema';

import { PeppolInvoiceLinePeriod } from '#/schemas/fields/peppol-invoice-line-period-schema.ts';
import { CBC_NAMESPACE, CAC_NAMESPACE } from '#/schemas/namespaces.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { opaque } from '#/schemas/utils/opaque.ts';
import { PeppolVatDateCode } from '#/schemas/values/vat-date-code-schema.ts';

/**
 * @description A group of business terms providing information on the invoice period. Also called delivery period. If the group is used, the
 * invoiceing period start date and/or end date must be used.
 *
 * @summary DELIVERY OR INVOICE PERIOD
 *
 * @name `cac:InvoicePeriod`
 */
export class PeppolInvoicePeriod extends opaque<PeppolInvoicePeriod>()(
  /*@__PURE__*/ PeppolInvoiceLinePeriod.pipe(
    /*@__PURE__*/ Schema.fieldsAssign({
      /**
       * @description The code of the date when the VAT becomes acccountable for the Seller and the Buyer.
       *
       * @example
       *   `35`;
       *
       * @summary Value added tax point date code
       *
       * @name `cbc:DescriptionCode`
       */
      descriptionCode: /*@__PURE__*/ PeppolVatDateCode.pipe(
        /*@__PURE__*/ annotateMetadata({
          xmlNamespace: CBC_NAMESPACE,
          xmlPrefix: 'cbc',
          xmlName: 'DescriptionCode',
          description: 'The code of the date when the VAT becomes acccountable for the Seller and the Buyer.',
          examples: ['35'],
          title: 'Value added tax point date code',
        }),
        Schema.optional
      ),
    }),
    /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'InvoicePeriod' }),
    Schema.toStandardSchemaV1
  )
) {}
