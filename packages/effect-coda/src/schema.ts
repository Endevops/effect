import * as Schema from 'effect/Schema';

export const CodaSign = Schema.Literals(['credit', 'debit']);
export type CodaSign = typeof CodaSign.Type;

/**
 * @description Amount in the account currency. `amount` is always positive; `sign` carries direction.
 */
export class CodaAmount extends Schema.Opaque<CodaAmount, { readonly brand: unique symbol }>()(
  Schema.Struct({ sign: CodaSign, amount: Schema.Finite })
) {}

export const CodaAccountStructure = Schema.Literals([0, 1, 2, 3]);
export type CodaAccountStructure = typeof CodaAccountStructure.Type;

export class CodaAccount extends Schema.Opaque<CodaAccount, { readonly brand: unique symbol }>()(
  Schema.Struct({ structure: CodaAccountStructure, number: Schema.String, currency: Schema.NullOr(Schema.String) })
) {}

const OptionalText = Schema.NullOr(Schema.String);
const OptionalNumber = Schema.NullOr(Schema.Finite);
const OptionalInt = Schema.NullOr(Schema.Int);
const OptionalBoolean = Schema.NullOr(Schema.Boolean);

export class CodaCreditorReference extends Schema.TaggedClass<CodaCreditorReference, { readonly brand: unique symbol }>()('creditorReference', {
  reference: Schema.String,
  valid: Schema.Boolean,
}) {}

export class CodaStructuredCommunicationReference extends Schema.TaggedClass<
  CodaStructuredCommunicationReference,
  { readonly brand: unique symbol }
>()('structuredCommunication', { reference: Schema.String, valid: Schema.Boolean }) {}

export class CodaReconstitutedStructuredCommunication extends Schema.TaggedClass<
  CodaReconstitutedStructuredCommunication,
  { readonly brand: unique symbol }
>()('reconstitutedStructuredCommunication', { reference: Schema.String, valid: Schema.Boolean }) {}

export class CodaReferenceNumber extends Schema.TaggedClass<CodaReferenceNumber, { readonly brand: unique symbol }>()('referenceNumber', {
  reference: Schema.String,
}) {}

export class CodaOriginalAmount extends Schema.TaggedClass<CodaOriginalAmount, { readonly brand: unique symbol }>()('originalAmount', {
  amount: OptionalNumber,
  originalAmount: OptionalNumber,
  rate: OptionalNumber,
  currency: OptionalText,
  communication: Schema.String,
  country: OptionalText,
  eurAmount: OptionalNumber,
}) {}

export class CodaCalculation extends Schema.TaggedClass<CodaCalculation, { readonly brand: unique symbol }>()('calculation', {
  amount: OptionalNumber,
  baseAmount: OptionalNumber,
  percentage: OptionalNumber,
  minimum: OptionalBoolean,
  eurAmount: OptionalNumber,
}) {}

export class CodaClosing extends Schema.TaggedClass<CodaClosing, { readonly brand: unique symbol }>()('closing', {
  amount: OptionalNumber,
  interestBasis: OptionalNumber,
  interestRate: OptionalNumber,
  from: OptionalText,
  to: OptionalText,
}) {}

export class CodaPosGlobalisation extends Schema.TaggedClass<CodaPosGlobalisation, { readonly brand: unique symbol }>()('posGlobalisation', {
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

export class CodaAtmPosDebit extends Schema.TaggedClass<CodaAtmPosDebit, { readonly brand: unique symbol }>()('atmPosDebit', {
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

export class CodaPosCredit extends Schema.TaggedClass<CodaPosCredit, { readonly brand: unique symbol }>()('posCredit', {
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

export class CodaTerminalCashDeposit extends Schema.TaggedClass<CodaTerminalCashDeposit, { readonly brand: unique symbol }>()('terminalCashDeposit', {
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

export class CodaCommercialBill extends Schema.TaggedClass<CodaCommercialBill, { readonly brand: unique symbol }>()('commercialBill', {
  amount: OptionalNumber,
  maturityDate: OptionalText,
  conventionalMaturityDate: OptionalText,
  issueDate: OptionalText,
  companyNumber: OptionalText,
  currency: OptionalText,
  billNumber: OptionalText,
  exchangeRate: OptionalNumber,
}) {}

export class CodaBillInterest extends Schema.TaggedClass<CodaBillInterest, { readonly brand: unique symbol }>()('billInterest', {
  days: OptionalInt,
  interestRate: OptionalNumber,
  baseAmount: OptionalNumber,
  minimum: OptionalBoolean,
  billNumber: OptionalText,
  maturityDate: OptionalText,
}) {}

export class CodaFeesAndCommissions extends Schema.TaggedClass<CodaFeesAndCommissions, { readonly brand: unique symbol }>()('feesAndCommissions', {
  startDate: OptionalText,
  maturityDate: OptionalText,
  baseAmount: OptionalNumber,
  percentage: OptionalNumber,
  termDays: OptionalInt,
  minimum: OptionalBoolean,
  guaranteeNumber: OptionalText,
}) {}

export class CodaCreditCard extends Schema.TaggedClass<CodaCreditCard, { readonly brand: unique symbol }>()('creditCard', {
  pan: OptionalText,
  issuingInstitution: OptionalInt,
  invoiceNumber: OptionalText,
  identificationNumber: OptionalText,
  date: OptionalText,
}) {}

export class CodaCredit extends Schema.TaggedClass<CodaCredit, { readonly brand: unique symbol }>()('credit', {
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

export class CodaTermInvestment extends Schema.TaggedClass<CodaTermInvestment, { readonly brand: unique symbol }>()('termInvestment', {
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

export class CodaSepaDirectDebit extends Schema.TaggedClass<CodaSepaDirectDebit, { readonly brand: unique symbol }>()('sepaDirectDebit', {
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

export class CodaUnknownStructured extends Schema.TaggedClass<CodaUnknownStructured, { readonly brand: unique symbol }>()('unknownStructured', {
  format: Schema.String,
  raw: Schema.String,
}) {}

/**
 * @description Decoded payloads for the structured communication formats in Annex III.
 */
export const CodaStructuredCommunication = Schema.Union([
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
export class CodaCommunication extends Schema.Opaque<CodaCommunication, { readonly brand: unique symbol }>()(
  Schema.Struct({
    type: Schema.Literals(['unstructured', 'structured']),
    format: Schema.NullOr(Schema.String),
    text: Schema.String,
    parsed: Schema.NullOr(CodaStructuredCommunication),
  })
) {}

export class CodaHeader extends Schema.Opaque<CodaHeader, { readonly brand: unique symbol }>()(
  Schema.Struct({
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

export class CodaOldBalance extends Schema.Opaque<CodaOldBalance, { readonly brand: unique symbol }>()(
  Schema.Struct({
    lineNumber: Schema.Int,
    statementNumber: Schema.String,
    account: CodaAccount,
    balance: CodaAmount,
    date: Schema.String,
    accountHolderName: Schema.String,
    accountDescription: Schema.String,
  })
) {}

export class CodaInformation extends Schema.Opaque<CodaInformation, { readonly brand: unique symbol }>()(
  Schema.Struct({
    lineNumber: Schema.Int,
    sequenceNumber: Schema.Int,
    detailNumber: Schema.Int,
    bankReference: Schema.String,
    transactionCode: Schema.String,
    communication: CodaCommunication,
  })
) {}

export class CodaMovement extends Schema.Opaque<CodaMovement, { readonly brand: unique symbol }>()(
  Schema.Struct({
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
  })
) {}

export class CodaNewBalance extends Schema.Opaque<CodaNewBalance, { readonly brand: unique symbol }>()(
  Schema.Struct({ lineNumber: Schema.Int, statementNumber: Schema.String, account: CodaAccount, balance: CodaAmount, date: Schema.String })
) {}

export class CodaFreeCommunication extends Schema.Opaque<CodaFreeCommunication, { readonly brand: unique symbol }>()(
  Schema.Struct({ sequenceNumber: Schema.Int, text: Schema.String })
) {}

export class CodaTrailer extends Schema.Opaque<CodaTrailer, { readonly brand: unique symbol }>()(
  Schema.Struct({
    lineNumber: Schema.Int,
    recordCount: Schema.Int,
    debitTotal: Schema.Finite,
    creditTotal: Schema.Finite,
    multipleFileCode: Schema.Int,
  })
) {}

export class CodaDocument extends Schema.Opaque<CodaDocument, { readonly brand: unique symbol }>()(
  Schema.Struct({
    header: Schema.NullOr(CodaHeader),
    oldBalance: Schema.NullOr(CodaOldBalance),
    movements: Schema.Array(CodaMovement),
    newBalance: Schema.NullOr(CodaNewBalance),
    freeCommunications: Schema.Array(CodaFreeCommunication),
    trailer: Schema.NullOr(CodaTrailer),
  })
) {}
