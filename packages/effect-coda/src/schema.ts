import * as Schema from 'effect/Schema';

export const CodaSign = /*@__PURE__*/ Schema.Literals(['credit', 'debit']);
export type CodaSign = typeof CodaSign.Type;

/**
 * @description Amount in the account currency. `amount` is always positive; `sign` carries direction.
 */
export class CodaAmount
  extends /*@__PURE__*/ Schema.Opaque<CodaAmount, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({ sign: CodaSign, amount: Schema.Finite })
  ) {}

export const CodaAccountStructure = /*@__PURE__*/ Schema.Literals([0, 1, 2, 3]);
export type CodaAccountStructure = typeof CodaAccountStructure.Type;

export class CodaAccount
  extends /*@__PURE__*/ Schema.Opaque<CodaAccount, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({ structure: CodaAccountStructure, number: Schema.String, currency: /*@__PURE__*/ Schema.NullOr(Schema.String) })
  ) {}

const OptionalText = /*@__PURE__*/ Schema.NullOr(Schema.String);
const OptionalNumber = /*@__PURE__*/ Schema.NullOr(Schema.Finite);
const OptionalInt = /*@__PURE__*/ Schema.NullOr(Schema.Int);
const OptionalBoolean = /*@__PURE__*/ Schema.NullOr(Schema.Boolean);

export class CodaCreditorReference
  extends /*@__PURE__*/ Schema.TaggedClass<CodaCreditorReference, { readonly brand: unique symbol }>()('creditorReference', {
    reference: Schema.String,
    valid: Schema.Boolean,
  }) {}

export class CodaStructuredCommunicationReference
  extends /*@__PURE__*/ Schema.TaggedClass<CodaStructuredCommunicationReference, { readonly brand: unique symbol }>()('structuredCommunication', {
    reference: Schema.String,
    valid: Schema.Boolean,
  }) {}

export class CodaReconstitutedStructuredCommunication
  extends /*@__PURE__*/ Schema.TaggedClass<CodaReconstitutedStructuredCommunication, { readonly brand: unique symbol }>()(
    'reconstitutedStructuredCommunication',
    { reference: Schema.String, valid: Schema.Boolean }
  ) {}

export class CodaReferenceNumber
  extends /*@__PURE__*/ Schema.TaggedClass<CodaReferenceNumber, { readonly brand: unique symbol }>()('referenceNumber', {
    reference: Schema.String,
  }) {}

export class CodaOriginalAmount
  extends /*@__PURE__*/ Schema.TaggedClass<CodaOriginalAmount, { readonly brand: unique symbol }>()('originalAmount', {
    amount: OptionalNumber,
    originalAmount: OptionalNumber,
    rate: OptionalNumber,
    currency: OptionalText,
    communication: Schema.String,
    country: OptionalText,
    eurAmount: OptionalNumber,
  }) {}

export class CodaCalculation
  extends /*@__PURE__*/ Schema.TaggedClass<CodaCalculation, { readonly brand: unique symbol }>()('calculation', {
    amount: OptionalNumber,
    baseAmount: OptionalNumber,
    percentage: OptionalNumber,
    minimum: OptionalBoolean,
    eurAmount: OptionalNumber,
  }) {}

export class CodaClosing
  extends /*@__PURE__*/ Schema.TaggedClass<CodaClosing, { readonly brand: unique symbol }>()('closing', {
    amount: OptionalNumber,
    interestBasis: OptionalNumber,
    interestRate: OptionalNumber,
    from: OptionalText,
    to: OptionalText,
  }) {}

export class CodaPosGlobalisation
  extends /*@__PURE__*/ Schema.TaggedClass<CodaPosGlobalisation, { readonly brand: unique symbol }>()('posGlobalisation', {
    cardScheme: OptionalInt,
    posNumber: OptionalText,
    periodNumber: OptionalInt,
    firstSequenceNumber: OptionalInt,
    firstDate: OptionalText,
    lastSequenceNumber: OptionalInt,
    lastDate: OptionalText,
    transactionType: OptionalInt,
    terminalName: OptionalText,
    terminalCity: OptionalText,
  }) {}

export class CodaAtmPosDebit
  extends /*@__PURE__*/ Schema.TaggedClass<CodaAtmPosDebit, { readonly brand: unique symbol }>()('atmPosDebit', {
    pan: OptionalText,
    cardScheme: OptionalInt,
    terminalNumber: OptionalText,
    sequenceNumber: OptionalInt,
    date: OptionalText,
    time: OptionalText,
    transactionType: OptionalInt,
    terminalName: OptionalText,
    terminalCity: OptionalText,
    originalAmount: OptionalNumber,
    rate: OptionalNumber,
    currency: OptionalText,
    volume: OptionalNumber,
    productCode: OptionalInt,
    unitPrice: OptionalNumber,
  }) {}

export class CodaPosCredit
  extends /*@__PURE__*/ Schema.TaggedClass<CodaPosCredit, { readonly brand: unique symbol }>()('posCredit', {
    cardScheme: OptionalInt,
    posNumber: OptionalText,
    periodNumber: OptionalInt,
    sequenceNumber: OptionalInt,
    date: OptionalText,
    time: OptionalText,
    transactionType: OptionalInt,
    terminalName: OptionalText,
    terminalCity: OptionalText,
    reference: Schema.String,
  }) {}

export class CodaTerminalCashDeposit
  extends /*@__PURE__*/ Schema.TaggedClass<CodaTerminalCashDeposit, { readonly brand: unique symbol }>()('terminalCashDeposit', {
    pan: OptionalText,
    cardScheme: OptionalInt,
    terminalNumber: OptionalText,
    sequenceNumber: OptionalInt,
    paymentDate: OptionalText,
    time: OptionalText,
    validationDate: OptionalText,
    validationSequenceNumber: OptionalInt,
    originalAmount: OptionalNumber,
    conformityCode: OptionalText,
    terminalName: OptionalText,
    terminalCity: OptionalText,
    message: Schema.String,
  }) {}

export class CodaCommercialBill
  extends /*@__PURE__*/ Schema.TaggedClass<CodaCommercialBill, { readonly brand: unique symbol }>()('commercialBill', {
    amount: OptionalNumber,
    maturityDate: OptionalText,
    conventionalMaturityDate: OptionalText,
    issueDate: OptionalText,
    companyNumber: OptionalText,
    currency: OptionalText,
    billNumber: OptionalText,
    exchangeRate: OptionalNumber,
  }) {}

export class CodaBillInterest
  extends /*@__PURE__*/ Schema.TaggedClass<CodaBillInterest, { readonly brand: unique symbol }>()('billInterest', {
    days: OptionalInt,
    interestRate: OptionalNumber,
    baseAmount: OptionalNumber,
    minimum: OptionalBoolean,
    billNumber: OptionalText,
    maturityDate: OptionalText,
  }) {}

export class CodaFeesAndCommissions
  extends /*@__PURE__*/ Schema.TaggedClass<CodaFeesAndCommissions, { readonly brand: unique symbol }>()('feesAndCommissions', {
    startDate: OptionalText,
    maturityDate: OptionalText,
    baseAmount: OptionalNumber,
    percentage: OptionalNumber,
    termDays: OptionalInt,
    minimum: OptionalBoolean,
    guaranteeNumber: OptionalText,
  }) {}

export class CodaCreditCard
  extends /*@__PURE__*/ Schema.TaggedClass<CodaCreditCard, { readonly brand: unique symbol }>()('creditCard', {
    pan: OptionalText,
    issuingInstitution: OptionalInt,
    invoiceNumber: OptionalText,
    identificationNumber: OptionalText,
    date: OptionalText,
  }) {}

export class CodaCredit
  extends /*@__PURE__*/ Schema.TaggedClass<CodaCredit, { readonly brand: unique symbol }>()('credit', {
    accountNumber: OptionalText,
    extension: OptionalText,
    oldBalance: OptionalNumber,
    newBalance: OptionalNumber,
    foreignAmount: OptionalNumber,
    currency: OptionalText,
    startDate: OptionalText,
    endDate: OptionalText,
    rate: OptionalNumber,
    transactionReference: OptionalText,
  }) {}

export class CodaTermInvestment
  extends /*@__PURE__*/ Schema.TaggedClass<CodaTermInvestment, { readonly brand: unique symbol }>()('termInvestment', {
    depositNumber: OptionalText,
    depositAmount: OptionalNumber,
    accountCurrencyAmount: OptionalNumber,
    startDate: OptionalText,
    endDate: OptionalText,
    interestRate: OptionalNumber,
    interestAmount: OptionalNumber,
    currency: OptionalText,
    rate: OptionalNumber,
  }) {}

export class CodaSepaDirectDebit
  extends /*@__PURE__*/ Schema.TaggedClass<CodaSepaDirectDebit, { readonly brand: unique symbol }>()('sepaDirectDebit', {
    settlementDate: OptionalText,
    directDebitType: OptionalInt,
    scheme: OptionalInt,
    paymentStatus: OptionalInt,
    creditorId: Schema.String,
    mandateReference: Schema.String,
    communication: Schema.String,
    rTransactionType: OptionalText,
    reason: OptionalText,
  }) {}

export class CodaUnknownStructured
  extends /*@__PURE__*/ Schema.TaggedClass<CodaUnknownStructured, { readonly brand: unique symbol }>()('unknownStructured', {
    format: Schema.String,
    raw: Schema.String,
  }) {}

/**
 * @description Decoded payloads for the structured communication formats in Annex III.
 */
export const CodaStructuredCommunication = /*@__PURE__*/ Schema.Union([
  CodaCreditorReference,
  CodaStructuredCommunicationReference,
  CodaReconstitutedStructuredCommunication,
  CodaReferenceNumber,
  CodaOriginalAmount,
  CodaCalculation,
  CodaClosing,
  CodaPosGlobalisation,
  CodaAtmPosDebit,
  CodaPosCredit,
  CodaTerminalCashDeposit,
  CodaCommercialBill,
  CodaBillInterest,
  CodaFeesAndCommissions,
  CodaCreditCard,
  CodaCredit,
  CodaTermInvestment,
  CodaSepaDirectDebit,
  CodaUnknownStructured,
]);
export type CodaStructuredCommunication = typeof CodaStructuredCommunication.Type;

/**
 * @description Structured CODA communication. `format` is the three-digit structured communication code (for example "101" for an OGM) and is null
 * when the communication is free text. `parsed` is null for free text, the decoded payload for a known format, or `unknownStructured` for a newer
 * format code.
 */
export class CodaCommunication
  extends /*@__PURE__*/ Schema.Opaque<CodaCommunication, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      type: /*@__PURE__*/ Schema.Literals(['unstructured', 'structured']),
      format: /*@__PURE__*/ Schema.NullOr(Schema.String),
      text: Schema.String,
      parsed: /*@__PURE__*/ Schema.NullOr(CodaStructuredCommunication),
    })
  ) {}

export class CodaHeader
  extends /*@__PURE__*/ Schema.Opaque<CodaHeader, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      lineNumber: Schema.Int,
      creationDate: Schema.String,
      bankIdentification: Schema.String,
      applicationCode: Schema.String,
      duplicate: Schema.Boolean,
      fileReference: Schema.String,
      addressee: Schema.String,
      bic: Schema.String,
      companyId: Schema.String,
      separateApplicationCode: Schema.String,
      transactionReference: Schema.String,
      relatedReference: Schema.String,
      version: Schema.Int,
    })
  ) {}

export class CodaOldBalance
  extends /*@__PURE__*/ Schema.Opaque<CodaOldBalance, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      lineNumber: Schema.Int,
      statementNumber: Schema.String,
      account: CodaAccount,
      balance: CodaAmount,
      date: Schema.String,
      accountHolderName: Schema.String,
      accountDescription: Schema.String,
    })
  ) {}

export class CodaInformation
  extends /*@__PURE__*/ Schema.Opaque<CodaInformation, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      lineNumber: Schema.Int,
      sequenceNumber: Schema.Int,
      detailNumber: Schema.Int,
      bankReference: Schema.String,
      transactionCode: Schema.String,
      communication: CodaCommunication,
    })
  ) {}

export class CodaMovement
  extends /*@__PURE__*/ Schema.Opaque<CodaMovement, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      lineNumber: Schema.Int,
      sequenceNumber: Schema.Int,
      detailNumber: Schema.Int,
      bankReference: Schema.String,
      sign: CodaSign,
      amount: Schema.Finite,
      valueDate: /*@__PURE__*/ Schema.NullOr(Schema.String),
      transactionCode: Schema.String,
      communication: CodaCommunication,
      entryDate: Schema.String,
      statementNumber: Schema.String,
      globalisationCode: /*@__PURE__*/ Schema.NullOr(Schema.Int),
      customerReference: Schema.String,
      counterpartyBic: Schema.String,
      rTransactionType: /*@__PURE__*/ Schema.NullOr(Schema.String),
      returnReasonCode: Schema.String,
      categoryPurpose: Schema.String,
      purpose: Schema.String,
      counterpartyAccount: Schema.String,
      counterpartyName: Schema.String,
      information: /*@__PURE__*/ Schema.Array(CodaInformation),
    })
  ) {}

export class CodaNewBalance
  extends /*@__PURE__*/ Schema.Opaque<CodaNewBalance, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      lineNumber: Schema.Int,
      statementNumber: Schema.String,
      account: CodaAccount,
      balance: CodaAmount,
      date: Schema.String,
    })
  ) {}

export class CodaFreeCommunication
  extends /*@__PURE__*/ Schema.Opaque<CodaFreeCommunication, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({ sequenceNumber: Schema.Int, text: Schema.String })
  ) {}

export class CodaTrailer
  extends /*@__PURE__*/ Schema.Opaque<CodaTrailer, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      lineNumber: Schema.Int,
      recordCount: Schema.Int,
      debitTotal: Schema.Finite,
      creditTotal: Schema.Finite,
      multipleFileCode: Schema.Int,
    })
  ) {}

export class CodaDocument
  extends /*@__PURE__*/ Schema.Opaque<CodaDocument, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      header: /*@__PURE__*/ Schema.NullOr(CodaHeader),
      oldBalance: /*@__PURE__*/ Schema.NullOr(CodaOldBalance),
      movements: /*@__PURE__*/ Schema.Array(CodaMovement),
      newBalance: /*@__PURE__*/ Schema.NullOr(CodaNewBalance),
      freeCommunications: /*@__PURE__*/ Schema.Array(CodaFreeCommunication),
      trailer: /*@__PURE__*/ Schema.NullOr(CodaTrailer),
    })
  ) {}
