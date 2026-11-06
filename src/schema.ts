import { Schema } from 'effect';

import { formatDocument, formatPretty } from './pretty.ts';

export const CodaSign = Schema.Literals(['credit', 'debit']);
export type CodaSign = typeof CodaSign.Type;

/**
 * @description Amount in the account currency. `amount` is always positive; `sign` carries direction.
 */
export class CodaAmount extends Schema.Class<CodaAmount>('CodaAmount')({ sign: CodaSign, amount: Schema.Finite }) {
  override toString(): string {
    return formatPretty(this);
  }
}

export const CodaAccountStructure = Schema.Literals([0, 1, 2, 3]);
export type CodaAccountStructure = typeof CodaAccountStructure.Type;

export class CodaAccount extends Schema.Class<CodaAccount>('CodaAccount')({
  structure: CodaAccountStructure,
  number: Schema.String,
  currency: Schema.NullOr(Schema.String),
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

const OptionalText = Schema.NullOr(Schema.String);
const OptionalNumber = Schema.NullOr(Schema.Finite);
const OptionalInt = Schema.NullOr(Schema.Int);
const OptionalBoolean = Schema.NullOr(Schema.Boolean);

export class CodaCreditorReference extends Schema.TaggedClass<CodaCreditorReference>()('creditorReference', {
  reference: Schema.String,
  valid: Schema.Boolean,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaStructuredCommunicationReference extends Schema.TaggedClass<CodaStructuredCommunicationReference>()('structuredCommunication', {
  reference: Schema.String,
  valid: Schema.Boolean,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaReconstitutedStructuredCommunication extends Schema.TaggedClass<CodaReconstitutedStructuredCommunication>()(
  'reconstitutedStructuredCommunication',
  { reference: Schema.String, valid: Schema.Boolean }
) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaReferenceNumber extends Schema.TaggedClass<CodaReferenceNumber>()('referenceNumber', { reference: Schema.String }) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaOriginalAmount extends Schema.TaggedClass<CodaOriginalAmount>()('originalAmount', {
  amount: OptionalNumber,
  originalAmount: OptionalNumber,
  rate: OptionalNumber,
  currency: OptionalText,
  communication: Schema.String,
  country: OptionalText,
  eurAmount: OptionalNumber,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaCalculation extends Schema.TaggedClass<CodaCalculation>()('calculation', {
  amount: OptionalNumber,
  baseAmount: OptionalNumber,
  percentage: OptionalNumber,
  minimum: OptionalBoolean,
  eurAmount: OptionalNumber,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaClosing extends Schema.TaggedClass<CodaClosing>()('closing', {
  amount: OptionalNumber,
  interestBasis: OptionalNumber,
  interestRate: OptionalNumber,
  from: OptionalText,
  to: OptionalText,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaPosGlobalisation extends Schema.TaggedClass<CodaPosGlobalisation>()('posGlobalisation', {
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
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaAtmPosDebit extends Schema.TaggedClass<CodaAtmPosDebit>()('atmPosDebit', {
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
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaPosCredit extends Schema.TaggedClass<CodaPosCredit>()('posCredit', {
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
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaTerminalCashDeposit extends Schema.TaggedClass<CodaTerminalCashDeposit>()('terminalCashDeposit', {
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
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaCommercialBill extends Schema.TaggedClass<CodaCommercialBill>()('commercialBill', {
  amount: OptionalNumber,
  maturityDate: OptionalText,
  conventionalMaturityDate: OptionalText,
  issueDate: OptionalText,
  companyNumber: OptionalText,
  currency: OptionalText,
  billNumber: OptionalText,
  exchangeRate: OptionalNumber,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaBillInterest extends Schema.TaggedClass<CodaBillInterest>()('billInterest', {
  days: OptionalInt,
  interestRate: OptionalNumber,
  baseAmount: OptionalNumber,
  minimum: OptionalBoolean,
  billNumber: OptionalText,
  maturityDate: OptionalText,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaFeesAndCommissions extends Schema.TaggedClass<CodaFeesAndCommissions>()('feesAndCommissions', {
  startDate: OptionalText,
  maturityDate: OptionalText,
  baseAmount: OptionalNumber,
  percentage: OptionalNumber,
  termDays: OptionalInt,
  minimum: OptionalBoolean,
  guaranteeNumber: OptionalText,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaCreditCard extends Schema.TaggedClass<CodaCreditCard>()('creditCard', {
  pan: OptionalText,
  issuingInstitution: OptionalInt,
  invoiceNumber: OptionalText,
  identificationNumber: OptionalText,
  date: OptionalText,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaCredit extends Schema.TaggedClass<CodaCredit>()('credit', {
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
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaTermInvestment extends Schema.TaggedClass<CodaTermInvestment>()('termInvestment', {
  depositNumber: OptionalText,
  depositAmount: OptionalNumber,
  accountCurrencyAmount: OptionalNumber,
  startDate: OptionalText,
  endDate: OptionalText,
  interestRate: OptionalNumber,
  interestAmount: OptionalNumber,
  currency: OptionalText,
  rate: OptionalNumber,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaSepaDirectDebit extends Schema.TaggedClass<CodaSepaDirectDebit>()('sepaDirectDebit', {
  settlementDate: OptionalText,
  directDebitType: OptionalInt,
  scheme: OptionalInt,
  paymentStatus: OptionalInt,
  creditorId: Schema.String,
  mandateReference: Schema.String,
  communication: Schema.String,
  rTransactionType: OptionalText,
  reason: OptionalText,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaUnknownStructured extends Schema.TaggedClass<CodaUnknownStructured>()('unknownStructured', {
  format: Schema.String,
  raw: Schema.String,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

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
export class CodaCommunication extends Schema.Class<CodaCommunication>('CodaCommunication')({
  type: Schema.Literals(['unstructured', 'structured']),
  format: Schema.NullOr(Schema.String),
  text: Schema.String,
  parsed: Schema.NullOr(CodaStructuredCommunication),
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaHeader extends Schema.Class<CodaHeader>('CodaHeader')({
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
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaOldBalance extends Schema.Class<CodaOldBalance>('CodaOldBalance')({
  lineNumber: Schema.Int,
  statementNumber: Schema.String,
  account: CodaAccount,
  balance: CodaAmount,
  date: Schema.String,
  accountHolderName: Schema.String,
  accountDescription: Schema.String,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaInformation extends Schema.Class<CodaInformation>('CodaInformation')({
  lineNumber: Schema.Int,
  sequenceNumber: Schema.Int,
  detailNumber: Schema.Int,
  bankReference: Schema.String,
  transactionCode: Schema.String,
  communication: CodaCommunication,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaMovement extends Schema.Class<CodaMovement>('CodaMovement')({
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
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaNewBalance extends Schema.Class<CodaNewBalance>('CodaNewBalance')({
  lineNumber: Schema.Int,
  statementNumber: Schema.String,
  account: CodaAccount,
  balance: CodaAmount,
  date: Schema.String,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaFreeCommunication extends Schema.Class<CodaFreeCommunication>('CodaFreeCommunication')({
  sequenceNumber: Schema.Int,
  text: Schema.String,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaTrailer extends Schema.Class<CodaTrailer>('CodaTrailer')({
  lineNumber: Schema.Int,
  recordCount: Schema.Int,
  debitTotal: Schema.Finite,
  creditTotal: Schema.Finite,
  multipleFileCode: Schema.Int,
}) {
  override toString(): string {
    return formatPretty(this);
  }
}

export class CodaDocument extends Schema.Class<CodaDocument>('CodaDocument')({
  header: Schema.NullOr(CodaHeader),
  oldBalance: Schema.NullOr(CodaOldBalance),
  movements: Schema.Array(CodaMovement),
  newBalance: Schema.NullOr(CodaNewBalance),
  freeCommunications: Schema.Array(CodaFreeCommunication),
  trailer: Schema.NullOr(CodaTrailer),
}) {
  override toString(): string {
    const statement = this.oldBalance?.statementNumber ?? this.newBalance?.statementNumber;
    const movements = this.movements.length;
    const parts: Array<string> = [];

    if (statement !== undefined) parts.push(`statement ${statement}`);
    if (this.header !== null) parts.push(this.header.creationDate);
    parts.push(`${movements} ${movements === 1 ? 'movement' : 'movements'}`);

    return formatDocument(this, parts);
  }
}
