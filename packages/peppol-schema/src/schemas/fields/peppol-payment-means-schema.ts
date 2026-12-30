import * as Schema from 'effect/Schema';
import * as SchemaGetter from 'effect/SchemaGetter';

import { PeppolIdentifier } from '#/schemas/fields/peppol-identifier-schema.ts';
import { CAC_NAMESPACE, CBC_NAMESPACE } from '#/schemas/namespaces.ts';
import { PeppolIsoDateString } from '#/schemas/peppol-iso-date-string.ts';
import { annotateMetadata } from '#/schemas/utils/annotate-metadata.ts';
import { PeppolPaymentMeansCodeValue } from '#/schemas/values/payment-means-code-schema.ts';

/**
 * @description The account to be debited by a direct debit.
 *
 * @example
 *   ```ts
 *   { id: '12345676543' }
 *   ```;
 *
 * @see {@link PeppolPaymentMandate}
 */
export class PeppolPaymentMandatePayerFinancialAccountId extends Schema.Opaque<
  PeppolPaymentMandatePayerFinancialAccountId,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description The account to be debited by the direct debit.
     *
     * @example
     *   `12345676543`;
     *
     * @summary Debited account identifier
     *
     * @name `cbc:ID`
     */
    id: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID', pii: 'identifier' })),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description A group of business terms to specify a direct debit, including the mandate reference and the debited account.
 *
 * @example
 *   ```ts
 *   { id: 'MandateReference', payerFinancialAccountId: { id: '12345676543' } }
 *   ```;
 *
 * @see {@link PeppolPaymentMeans}
 */
export class PeppolPaymentMandate extends Schema.Opaque<PeppolPaymentMandate, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description Unique identifier assigned by the Payee for referencing the direct debit mandate. Used in order to pre-notify the Buyer of a SEPA
     * direct debit.
     *
     * @summary Mandate reference identifier
     *
     * @name cbc:ID
     */
    id: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'ID',
        description:
          'Unique identifier assigned by the Payee for referencing the direct debit mandate. Used in order to pre-notify the Buyer of a SEPA direct debit.',
        title: 'Mandate reference identifier',
        pii: 'identifier',
      }),
      Schema.optional
    ),
    /**
     * @description The account to be debited by the direct debit.
     *
     * @example
     *   `12345676543`;
     *
     * @summary Debited account identifier
     *
     * @name `cac:PayerFinancialAccount`
     */
    payerFinancialAccountId: /*@__PURE__*/ PeppolPaymentMandatePayerFinancialAccountId.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'PayerFinancialAccount' }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description The financial institution a payment account is held at, when a sender nests it under the branch element. Wraps the
 * `cac:FinancialInstitution` element.
 *
 * @example
 *   ```ts
 *   { id: { id: 'BIC324098', schemeId: 'BIC' } }
 *   ```;
 *
 * @see {@link PeppolPayeeFinancialAccountFinancialInstitutionBranch}
 */
export class PeppolPayeeFinancialAccountFinancialInstitution extends Schema.Opaque<
  PeppolPayeeFinancialAccountFinancialInstitution,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @summary Payment service provider identifier
     *
     * @name `cbc:ID`
     */
    id: /*@__PURE__*/ PeppolIdentifier.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'ID' }), Schema.optional),
    /**
     * @summary Payment service provider name
     *
     * @name `cbc:Name`
     */
    name: /*@__PURE__*/ Schema.String.pipe(Schema.annotate({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'Name' }), Schema.optional),
  }).pipe(annotateMetadata({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'FinancialInstitution' }), Schema.toStandardSchemaV1)
) {}

/**
 * @description The payment service provider where the payee payment account is held, such as a BIC or national clearing code. The identifier is
 * either the branch element's own `cbc:ID` or, when a document nests it, the `cac:FinancialInstitution/cbc:ID`.
 *
 * @example
 *   ```ts
 *   { id: 'BIC324098' }
 *   ```;
 *
 * @see {@link PeppolPayeeFinancialAccount}
 */
export class PeppolPayeeFinancialAccountFinancialInstitutionBranch extends Schema.Opaque<
  PeppolPayeeFinancialAccountFinancialInstitutionBranch,
  { readonly brand: unique symbol }
>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description An identifier for the payment service provider where a payment account is located. Such as a BIC or a national clearing code where
     * required. No identification scheme Identifier to be used.
     *
     * @example
     *   ```
     *   9999
     *   ```;
     *
     * @summary Payment service provider identifier
     *
     * @name `cbc:ID`
     */
    id: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'ID',
        description:
          ' An identifier for the payment service provider where a payment account is located. Such as a BIC or a national clearing code where required. No identification scheme Identifier to be used.',
      }),
      Schema.optional
    ),
    /**
     * @description The financial institution the branch belongs to, when the identifier is nested rather than carried directly on the branch element.
     *
     * @summary Financial institution
     *
     * @name `cac:FinancialInstitution`
     */
    financialInstitution: /*@__PURE__*/ PeppolPayeeFinancialAccountFinancialInstitution.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'FinancialInstitution' }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description The payment account to which payment should be made, such as an IBAN or BBAN, including the financial institution branch.
 *
 * @example
 *   ```ts
 *   { id: 'IBAN32423940', name: 'AccountName' }
 *   ```;
 *
 * @see {@link PeppolPaymentMeans}
 */
export class PeppolPayeeFinancialAccount extends Schema.Opaque<PeppolPayeeFinancialAccount, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description A unique identifier of the financial payment account, at a payment service provider, to which payment should be made. Such as IBAN
     * or BBAN.
     *
     * @summary Payment account identifier
     *
     * @name cbc:ID
     */
    id: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'ID',
        description:
          'A unique identifier of the financial payment account, at a payment service provider, to which payment should be made. Such as IBAN or BBAN.',
        title: 'Payment account identifier',
        pii: 'identifier',
      })
    ),
    /**
     * @description The name of the payment account, at a payment service provider, to which payment should be made.
     *
     * @summary Payment account name
     *
     * @name cbc:Name
     */
    name: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'Name',
        description: 'The name of the payment account, at a payment service provider, to which payment should be made.',
        title: 'Payment account name',
        pii: 'identifier',
      }),
      Schema.optional
    ),

    /**
     * @description An identifier for the payment service provider where a payment account is located. Such as a BIC or a national clearing code where
     * required. No identification scheme Identifier to be used.
     *
     * @example
     *   `9998`;
     *
     * @summary Payment service provider identifier
     *
     * @name `cac:FinancialInstitutionBranch`
     */
    financialInstitutionBranch: /*@__PURE__*/ PeppolPayeeFinancialAccountFinancialInstitutionBranch.pipe(
      /*@__PURE__*/ Schema.annotate({ xmlNamespace: CAC_NAMESPACE, xmlPrefix: 'cac', xmlName: 'FinancialInstitutionBranch' }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

/**
 * @description The card used for payment, including the card holder name and the primary account number.
 *
 * @example
 *   ```ts
 *   { networkId: 'VISA', primaryAccountNumberId: '1234' }
 *   ```;
 *
 * @see {@link PeppolPaymentMeans}
 */
export class PeppolCardAccount extends Schema.Opaque<PeppolCardAccount, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description The Primary Account Number (PAN) of the card used for payment. In accordance with card payments security standards, an invoice
     * should never include a full card primary account number.
     *
     * @example
     *   `1234`;
     *
     * @summary Payment card primary account number
     *
     * @name cbc:PrimaryAccountNumberID
     */
    primaryAccountNumberId: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'PrimaryAccountNumberID',
        description:
          'The Primary Account Number (PAN) of the card used for payment. In accordance with card payments security standards, an invoice should never include a full card primary account number.',
        title: 'Payment card primary account number',
        pii: 'identifier',
        examples: ['1234`'],
      })
    ),

    /**
     * @summary Syntax required element not related to a business term.
     *
     * @name cbc:NetworkID
     */
    networkId: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'NetworkID',
        title: 'Syntax required element not related to a business term.',
      })
    ),

    /**
     * @description The name of the payment card holder.
     *
     * @summary Payment card holder name
     *
     * @name cbc:HolderName
     */
    holderName: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'HolderName',
        description: 'The name of the payment card holder.',
        title: 'Payment card holder name',
        pii: 'identifier',
      }),
      Schema.optional
    ),
  }).pipe(Schema.toStandardSchemaV1)
) {}

const PeppolMeansCodeBaseSchema = /*@__PURE__*/ Schema.Struct({
  /**
   * @description The means, expressed as code, for how a payment is expected to be or has been settled.
   *
   * @example
   *   30;
   *
   * @summary Payment means type code
   *
   * @name `#text`
   */
  code: /*@__PURE__*/ PeppolPaymentMeansCodeValue.pipe(/*@__PURE__*/ annotateMetadata({ xmlValue: true })),
  /**
   * @description The means, expressed as text, for how a payment is expected to be or has been settled.
   *
   * @example
   *   Credit transfer
   *
   * @summary Payment means text
   *
   * @name `@name`
   */
  name: /*@__PURE__*/ Schema.String.pipe(
    /*@__PURE__*/ annotateMetadata({
      xmlAttribute: true,
      xmlName: 'name',
      description: 'The means, expressed as text, for how a payment is expected to be or has been settled.',
      title: 'Payment means text',
      examples: ['Credit transfer'],
    }),
    Schema.optional
  ),
});

/**
 * @description The means by which a payment is expected to be or has been settled, expressed as a UNCL 4461 code and optional text.
 *
 * @example
 *   ```ts
 *   { code: '30', name: 'Credit transfer' }
 *   ```;
 *
 * @see {@link PeppolPaymentMeans}
 */
export class PeppolPaymentMeansCode extends Schema.Union([
  PeppolMeansCodeBaseSchema,
  /*@__PURE__*/ Schema.String.pipe(
    Schema.decodeTo(PeppolMeansCodeBaseSchema, { encode: SchemaGetter.forbiddenEncoding, decode: SchemaGetter.transform(value => ({ code: value })) })
  ),
]).pipe(Schema.toStandardSchemaV1) {}

/**
 * @description A group of business terms providing information about the payment.
 *
 * @summary Payment means (credit transfer/direct debit/card)
 *
 * @name cac:PaymentMeans
 */
export class PeppolPaymentMeans extends Schema.Opaque<PeppolPaymentMeans, { readonly brand: unique symbol }>()(
  /*@__PURE__*/ Schema.Struct({
    /**
     * @description The means, expressed as code, for how a payment is expected to be or has been settled.
     *
     * @example
     *   30;
     *
     * @summary Payment means type code
     *
     * @name `cbc:PaymentMeansCode`
     */
    paymentMeansCode: PeppolPaymentMeansCode.pipe(annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'PaymentMeansCode' })),
    /**
     * @description The date when the payment is due.Format "YYYY-MM-DD". In case the Amount due for payment (BT-115) is positive, either the Payment
     * due date (BT-9) or the Payment terms (BT-20) shall be present.
     *
     * @remarks
     *   This should only be used with a credit note.
     *
     * @summary Payment due date
     *
     * @name `cbc:PaymentDueDate`
     */
    paymentDueDate: /*@__PURE__*/ PeppolIsoDateString.pipe(
      /*@__PURE__*/ annotateMetadata({ xmlNamespace: CBC_NAMESPACE, xmlPrefix: 'cbc', xmlName: 'PaymentDueDate' }),
      Schema.optional
    ),
    /**
     * @description A textual value used to establish a link between the payment and the Invoice, issued by the Seller. Used for creditor's critical
     * reconciliation information. This information element helps the Seller to assign an incoming payment to the relevant payment process.
     *
     * @example
     *   `432948234234234`;
     *
     * @summary Remittance information
     *
     * @name cbc:PaymentID
     */
    paymentId: /*@__PURE__*/ Schema.String.pipe(
      /*@__PURE__*/ annotateMetadata({
        xmlNamespace: CBC_NAMESPACE,
        xmlPrefix: 'cbc',
        xmlName: 'PaymentID',
        description:
          "A textual value used to establish a link between the payment and the Invoice, issued by the Seller. Used for creditor's critical reconciliation information. This information element helps the Seller to assign an incoming payment to the relevant payment process.",
        title: 'Remittance information',
        examples: ['432948234234234`'],
      }),
      Schema.optional
    ),
    /**
     * @description A group of business terms providing information about card used for payment contemporaneous with invoice issuance.
     *
     * @summary PAYMENT CARD INFORMATION
     *
     * @name cac:CardAccount
     */
    cardAccount: /*@__PURE__*/ PeppolCardAccount.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CAC_NAMESPACE,
        xmlPrefix: 'cac',
        xmlName: 'CardAccount',
        description: 'A group of business terms providing information about card used for payment contemporaneous with invoice issuance.',
        title: 'PAYMENT CARD INFORMATION',
      }),
      Schema.optional
    ),
    /**
     * @description A group of business terms to specify credit transfer payments.
     *
     * @summary CREDIT TRANSFER
     *
     * @name cac:PayeeFinancialAccount
     */
    payeeFinancialAccount: /*@__PURE__*/ PeppolPayeeFinancialAccount.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CAC_NAMESPACE,
        xmlPrefix: 'cac',
        xmlName: 'PayeeFinancialAccount',
        description: 'A group of business terms to specify credit transfer payments.',
        title: 'CREDIT TRANSFER',
      }),
      Schema.optional
    ),
    /**
     * @description A group of business terms to specify a direct debit.
     *
     * @summary DIRECT DEBIT
     *
     * @name cac:PaymentMandate
     */
    paymentMandate: /*@__PURE__*/ PeppolPaymentMandate.pipe(
      /*@__PURE__*/ Schema.annotate({
        xmlNamespace: CAC_NAMESPACE,
        xmlPrefix: 'cac',
        xmlName: 'PaymentMandate',
        description: 'A group of business terms to specify a direct debit.',
        title: 'DIRECT DEBIT',
      }),
      Schema.optional
    ),
  }).pipe(
    /*@__PURE__*/ Schema.annotate({
      xmlNamespace: CAC_NAMESPACE,
      xmlPrefix: 'cac',
      xmlName: 'PaymentMeans',
      title: 'PAYMENT INSTRUCTIONS A group of business terms providing information about the payment.',
    }),
    Schema.toStandardSchemaV1
  )
) {}
