import { Schema } from 'effect';

export const CodaSign = Schema.Literals(['credit', 'debit']);
export type CodaSign = typeof CodaSign.Type;

/**
 * @description Amount in the account currency. `amount` is always positive; `sign` carries direction.
 */
export const CodaAmount = Schema.Struct({ sign: CodaSign, amount: Schema.Finite });
export type CodaAmount = typeof CodaAmount.Type;

export const CodaAccountStructure = Schema.Literals([0, 1, 2, 3]);
export type CodaAccountStructure = typeof CodaAccountStructure.Type;

export const CodaAccount = Schema.Struct({ structure: CodaAccountStructure, number: Schema.String, currency: Schema.NullOr(Schema.String) });
export type CodaAccount = typeof CodaAccount.Type;

const OptionalText = Schema.NullOr(Schema.String);
const OptionalNumber = Schema.NullOr(Schema.Finite);
const OptionalInt = Schema.NullOr(Schema.Int);
const OptionalBoolean = Schema.NullOr(Schema.Boolean);

/**
 * @description Decoded payloads for the structured communication formats in Annex III.
 */
export const CodaStructuredCommunication = Schema.Union([
  Schema.TaggedStruct('creditorReference', { reference: Schema.String, valid: Schema.Boolean }),
  Schema.TaggedStruct('structuredCommunication', { reference: Schema.String, valid: Schema.Boolean }),
  Schema.TaggedStruct('reconstitutedStructuredCommunication', { reference: Schema.String, valid: Schema.Boolean }),
  Schema.TaggedStruct('referenceNumber', { reference: Schema.String }),
  Schema.TaggedStruct('originalAmount', {
    amount: OptionalNumber,
    originalAmount: OptionalNumber,
    rate: OptionalNumber,
    currency: OptionalText,
    communication: Schema.String,
    country: OptionalText,
    eurAmount: OptionalNumber,
  }),
  Schema.TaggedStruct('calculation', {
    amount: OptionalNumber,
    baseAmount: OptionalNumber,
    percentage: OptionalNumber,
    minimum: OptionalBoolean,
    eurAmount: OptionalNumber,
  }),
  Schema.TaggedStruct('closing', {
    amount: OptionalNumber,
    interestBasis: OptionalNumber,
    interestRate: OptionalNumber,
    from: OptionalText,
    to: OptionalText,
  }),
  Schema.TaggedStruct('posGlobalisation', {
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
  }),
  Schema.TaggedStruct('atmPosDebit', {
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
  }),
  Schema.TaggedStruct('posCredit', {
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
  }),
  Schema.TaggedStruct('terminalCashDeposit', {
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
  }),
  Schema.TaggedStruct('commercialBill', {
    amount: OptionalNumber,
    maturityDate: OptionalText,
    conventionalMaturityDate: OptionalText,
    issueDate: OptionalText,
    companyNumber: OptionalText,
    currency: OptionalText,
    billNumber: OptionalText,
    exchangeRate: OptionalNumber,
  }),
  Schema.TaggedStruct('billInterest', {
    days: OptionalInt,
    interestRate: OptionalNumber,
    baseAmount: OptionalNumber,
    minimum: OptionalBoolean,
    billNumber: OptionalText,
    maturityDate: OptionalText,
  }),
  Schema.TaggedStruct('feesAndCommissions', {
    startDate: OptionalText,
    maturityDate: OptionalText,
    baseAmount: OptionalNumber,
    percentage: OptionalNumber,
    termDays: OptionalInt,
    minimum: OptionalBoolean,
    guaranteeNumber: OptionalText,
  }),
  Schema.TaggedStruct('creditCard', {
    pan: OptionalText,
    issuingInstitution: OptionalInt,
    invoiceNumber: OptionalText,
    identificationNumber: OptionalText,
    date: OptionalText,
  }),
  Schema.TaggedStruct('credit', {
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
  }),
  Schema.TaggedStruct('termInvestment', {
    depositNumber: OptionalText,
    depositAmount: OptionalNumber,
    accountCurrencyAmount: OptionalNumber,
    startDate: OptionalText,
    endDate: OptionalText,
    interestRate: OptionalNumber,
    interestAmount: OptionalNumber,
    currency: OptionalText,
    rate: OptionalNumber,
  }),
  Schema.TaggedStruct('sepaDirectDebit', {
    settlementDate: OptionalText,
    directDebitType: OptionalInt,
    scheme: OptionalInt,
    paymentStatus: OptionalInt,
    creditorId: Schema.String,
    mandateReference: Schema.String,
    communication: Schema.String,
    rTransactionType: OptionalText,
    reason: OptionalText,
  }),
  Schema.TaggedStruct('unknownStructured', { format: Schema.String, raw: Schema.String }),
]);
export type CodaStructuredCommunication = typeof CodaStructuredCommunication.Type;

/**
 * @description Structured CODA communication. `format` is the three-digit structured communication code (for example "101" for an OGM) and is null
 * when the communication is free text. `parsed` is null for free text, the decoded payload for a known format, or `unknownStructured` for a newer
 * format code.
 */
export const CodaCommunication = Schema.Struct({
  type: Schema.Literals(['unstructured', 'structured']),
  format: Schema.NullOr(Schema.String),
  text: Schema.String,
  parsed: Schema.NullOr(CodaStructuredCommunication),
});
export type CodaCommunication = typeof CodaCommunication.Type;

export const CodaHeader = Schema.Struct({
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
});
export type CodaHeader = typeof CodaHeader.Type;

export const CodaOldBalance = Schema.Struct({
  lineNumber: Schema.Int,
  statementNumber: Schema.String,
  account: CodaAccount,
  balance: CodaAmount,
  date: Schema.String,
  accountHolderName: Schema.String,
  accountDescription: Schema.String,
});
export type CodaOldBalance = typeof CodaOldBalance.Type;

export const CodaInformation = Schema.Struct({
  lineNumber: Schema.Int,
  sequenceNumber: Schema.Int,
  detailNumber: Schema.Int,
  bankReference: Schema.String,
  transactionCode: Schema.String,
  communication: CodaCommunication,
});
export type CodaInformation = typeof CodaInformation.Type;

export const CodaMovement = Schema.Struct({
  lineNumber: Schema.Int,
  sequenceNumber: Schema.Int,
  detailNumber: Schema.Int,
  bankReference: Schema.String,
  sign: CodaSign,
  amount: Schema.Finite,
  valueDate: Schema.NullOr(Schema.String),
  transactionCode: Schema.String,
  communication: CodaCommunication,
  entryDate: Schema.String,
  statementNumber: Schema.String,
  globalisationCode: Schema.NullOr(Schema.Int),
  customerReference: Schema.String,
  counterpartyBic: Schema.String,
  rTransactionType: Schema.NullOr(Schema.String),
  returnReasonCode: Schema.String,
  categoryPurpose: Schema.String,
  purpose: Schema.String,
  counterpartyAccount: Schema.String,
  counterpartyName: Schema.String,
  information: Schema.Array(CodaInformation),
});
export type CodaMovement = typeof CodaMovement.Type;

export const CodaNewBalance = Schema.Struct({
  lineNumber: Schema.Int,
  statementNumber: Schema.String,
  account: CodaAccount,
  balance: CodaAmount,
  date: Schema.String,
});
export type CodaNewBalance = typeof CodaNewBalance.Type;

export const CodaFreeCommunication = Schema.Struct({ sequenceNumber: Schema.Int, text: Schema.String });
export type CodaFreeCommunication = typeof CodaFreeCommunication.Type;

export const CodaTrailer = Schema.Struct({
  lineNumber: Schema.Int,
  recordCount: Schema.Int,
  debitTotal: Schema.Finite,
  creditTotal: Schema.Finite,
  multipleFileCode: Schema.Int,
});
export type CodaTrailer = typeof CodaTrailer.Type;

export const CodaDocument = Schema.Struct({
  header: Schema.NullOr(CodaHeader),
  oldBalance: Schema.NullOr(CodaOldBalance),
  movements: Schema.Array(CodaMovement),
  newBalance: Schema.NullOr(CodaNewBalance),
  freeCommunications: Schema.Array(CodaFreeCommunication),
  trailer: Schema.NullOr(CodaTrailer),
});
export type CodaDocument = typeof CodaDocument.Type;
