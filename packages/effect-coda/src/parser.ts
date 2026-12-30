import type * as SchemaAST from 'effect/SchemaAST';

import * as Array from 'effect/Array';
import * as MutableHashMap from 'effect/MutableHashMap';
import * as Number from 'effect/Number';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';
import * as String from 'effect/String';

import type { CodaAccountStructure, CodaSign } from './schema.ts';
import type {
  CodaAccount,
  CodaCommunication,
  CodaDocument,
  CodaFreeCommunication,
  CodaHeader,
  CodaMovement,
  CodaNewBalance,
  CodaOldBalance,
  CodaTrailer,
} from './schema.ts';

import {
  AccountStructure,
  AmountDigits,
  BelgianAccountNumber,
  CodaDate,
  CodaSignDigit,
  CommunicationFormat,
  Currency,
  DEFAULT_YEAR_BASE,
  Digits,
  at,
  decodeField,
  text,
} from './fields.ts';
import { decodeStructuredCommunication } from './structured.ts';

// The plain-data form of each document type: parsers build these, and the public codec decodes them into the nominal types.
type Account = typeof CodaAccount.Encoded;
type Communication = typeof CodaCommunication.Encoded;
type Document = typeof CodaDocument.Encoded;
type FreeCommunication = typeof CodaFreeCommunication.Encoded;
type Header = typeof CodaHeader.Encoded;
type Movement = typeof CodaMovement.Encoded;
type NewBalance = typeof CodaNewBalance.Encoded;
type OldBalance = typeof CodaOldBalance.Encoded;
type Trailer = typeof CodaTrailer.Encoded;

const RECORD_LENGTH = 128;
const TRAILER_RECORD_TYPE = '9';

// Record types that exist, and whether they count toward trailer record 9 record count.
const RECORD_TYPE_KEYS = ['0', '1', '2', '3', '4', '8', '9'] as const;

const RecordType = /*@__PURE__*/ Schema.Literals(RECORD_TYPE_KEYS);
type RecordType = typeof RecordType.Type;
const decodeRecordType = /*@__PURE__*/ Schema.decodeUnknownResult(RecordType);

const RECORD_TYPES: Readonly<Record<RecordType, { readonly counted: boolean }>> = {
  '0': { counted: false },
  '1': { counted: true },
  '2': { counted: true },
  '3': { counted: true },
  '4': { counted: false },
  '8': { counted: true },
  '9': { counted: false },
};

const RECORD_TYPE_LIST = /*@__PURE__*/ Array.join(RECORD_TYPE_KEYS, ', ');

interface ParseState {
  errors: Array<SchemaIssue.Issue>;
  yearBase: number;
  countedRecords: number;
  debitTotalMilli: number;
  creditTotalMilli: number;
  totalsReliable: boolean;
  balancesReliable: boolean;
}

interface PendingCommunication {
  lineNumber: number;
  recordType: string;
  type: 'unstructured' | 'structured';
  format: string | null;
  chunks: Array<string>;
}

interface PendingInformation {
  lineNumber: number;
  sequenceNumber: number;
  detailNumber: number;
  bankReference: string;
  transactionCode: string;
  communication: PendingCommunication;
}

interface PendingMovement {
  lineNumber: number;
  sequenceNumber: number;
  detailNumber: number;
  bankReference: string;
  sign: CodaSign;
  amount: number;
  valueDate: string | null;
  transactionCode: string;
  communication: PendingCommunication;
  entryDate: string;
  statementNumber: string;
  globalisationCode: number | null;
  customerReference: string;
  counterpartyBic: string;
  rTransactionType: string | null;
  returnReasonCode: string;
  categoryPurpose: string;
  purpose: string;
  counterpartyAccount: string;
  counterpartyName: string;
  information: Array<PendingInformation>;
}

const where = (lineNumber: number, recordType: string): string => `Line ${lineNumber} (record ${recordType})`;
const detailKey = (sequenceNumber: number, detailNumber: number): string => `${sequenceNumber}:${detailNumber}`;
const milli = (value: number): number => Number.round(value * 1000, 0);
const formatAmount = (value: number): string => value.toFixed(3);

const makeState = (yearBase: number): ParseState => ({
  errors: [],
  yearBase,
  countedRecords: 0,
  debitTotalMilli: 0,
  creditTotalMilli: 0,
  totalsReliable: true,
  balancesReliable: true,
});

const fail = (state: ParseState, message: string, input: unknown, options: SchemaAST.ParseOptions): void => {
  state.errors.push(new SchemaIssue.InvalidValue({ message }, input, options));
};

const integerField = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  line: string,
  start: number,
  end: number,
  field: string,
  options: SchemaAST.ParseOptions
): Option.Option<number> => {
  const value = at(line, start, end);
  const parsed = decodeField(Digits, value, options);
  if (Result.isFailure(parsed)) {
    fail(state, `${where(lineNumber, recordType)}: field "${field}" must contain digits only, got "${value}".`, value, options);
    return Option.none();
  }
  return Option.some(parsed.success);
};

const amountField = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  line: string,
  start: number,
  end: number,
  field: string,
  options: SchemaAST.ParseOptions
): Option.Option<number> => {
  const value = at(line, start, end);
  const parsed = decodeField(AmountDigits, value, options);
  if (Result.isFailure(parsed)) {
    fail(state, `${where(lineNumber, recordType)}: field "${field}" must be 15 digits (12 digits and 3 decimals), got "${value}".`, value, options);
    return Option.none();
  }
  return Option.some(parsed.success / 1000);
};

const signField = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  line: string,
  position: number,
  field: string,
  options: SchemaAST.ParseOptions
): Option.Option<CodaSign> => {
  const value = at(line, position);
  const parsed = decodeField(CodaSignDigit, value, options);
  if (Result.isFailure(parsed)) {
    fail(state, `${where(lineNumber, recordType)}: field "${field}" must be "0" (credit) or "1" (debit), got "${value}".`, value, options);
    return Option.none();
  }
  return Option.some(parsed.success);
};

const dateField = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  line: string,
  start: number,
  end: number,
  field: string,
  allowZero: boolean,
  options: SchemaAST.ParseOptions
): Option.Option<string> => {
  const value = at(line, start, end);
  if (allowZero && value === '000000') return Option.none();

  const parsed = decodeField(CodaDate(state.yearBase), value, options);
  if (Result.isFailure(parsed)) {
    fail(state, `${where(lineNumber, recordType)}: field "${field}" ${parsed.failure}, got "${value}".`, value, options);
    return Option.none();
  }

  return Option.some(parsed.success);
};

const ACCOUNT_LAYOUTS: Record<
  CodaAccountStructure,
  { readonly number: readonly [start: number, end: number]; readonly currency: readonly [start: number, end: number]; readonly belgianNumber?: true }
> = {
  0: { number: [0, 12], currency: [13, 16], belgianNumber: true },
  1: { number: [0, 34], currency: [34, 37] },
  2: { number: [0, 31], currency: [34, 37] },
  3: { number: [0, 34], currency: [34, 37] },
};

const accountStructureField = (state: ParseState, lineNumber: number, line: string, options: SchemaAST.ParseOptions): CodaAccountStructure => {
  const value = at(line, 2);
  const parsed = decodeField(AccountStructure, value, options);
  if (Result.isSuccess(parsed)) return parsed.success;

  fail(state, `${where(lineNumber, '1')}: field "account structure" must be 0, 1, 2 or 3, got "${value}".`, value, options);
  return 0;
};

const validateAccountNumber = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  structure: CodaAccountStructure,
  number: string,
  options: SchemaAST.ParseOptions
): void => {
  // Febelfin CODA §7.5: structure 0 is a Belgian BBAN (12 digits); 1 is a foreign BBAN and 2/3 are IBANs (Belgian/foreign),
  // so the Belgian check applies to structure 0 only. Structures 1-3 are held to compact electronic form instead.
  if (number === '') {
    fail(state, `${where(lineNumber, recordType)}: field "account number" is empty.`, number, options);
  } else if (structure === 0) {
    const parsed = decodeField(BelgianAccountNumber, number, options);
    if (Result.isFailure(parsed)) {
      fail(state, `${where(lineNumber, recordType)}: field "account number" ${parsed.failure}, got "${number}".`, number, options);
    }
  } else if (/\s/.test(number)) {
    fail(state, `${where(lineNumber, recordType)}: field "account number" must not contain spaces, got "${number}".`, number, options);
  } else if (!/^[A-Za-z0-9]+$/.test(number)) {
    fail(state, `${where(lineNumber, recordType)}: field "account number" must be alphanumeric, got "${number}".`, number, options);
  }
};

const accountField = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  structure: CodaAccountStructure,
  raw: string,
  options: SchemaAST.ParseOptions
): Account => {
  const layout = ACCOUNT_LAYOUTS[structure];
  const number = String.trim(String.slice(...layout.number)(raw));
  const currency = String.trim(String.slice(...layout.currency)(raw)) || null;

  validateAccountNumber(state, lineNumber, recordType, structure, number, options);

  if (Predicate.isNotNull(currency)) {
    const parsed = decodeField(Currency, currency, options);
    if (Result.isFailure(parsed)) {
      fail(state, `${where(lineNumber, recordType)}: field "currency" ${parsed.failure}, got "${currency}".`, currency, options);
    }
  }

  return { structure, number, currency };
};

const startCommunication = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  line: string,
  typePosition: number,
  start: number,
  end: number,
  options: SchemaAST.ParseOptions
): Option.Option<PendingCommunication> => {
  const type = at(line, typePosition);
  const zone = at(line, start, end);

  if (type === '0') {
    return Option.some({ lineNumber, recordType, type: 'unstructured', format: null, chunks: [zone] });
  }

  if (type === '1') {
    const format = String.trim(String.slice(0, 3)(zone));
    const parsed = decodeField(CommunicationFormat, format, options);
    if (Result.isFailure(parsed)) {
      fail(state, `${where(lineNumber, recordType)}: field "communication format" ${parsed.failure}, got "${format}".`, format, options);
    }
    return Option.some({ lineNumber, recordType, type: 'structured', format, chunks: [String.slice(3)(zone)] });
  }

  fail(
    state,
    `${where(lineNumber, recordType)}: field "communication type" must be "0" (unstructured) or "1" (structured), got "${type}".`,
    type,
    options
  );
  return Option.none();
};

const finishCommunication = (communication: PendingCommunication, state: ParseState, options: SchemaAST.ParseOptions): Communication => {
  // Structured payloads are position-based, so their fixed-width chunks must
  // be joined without trimming at record boundaries.
  const value =
    communication.type === 'structured'
      ? String.trimEnd(Array.join(communication.chunks, ''))
      : String.trim(
          Array.join(
            Array.map(communication.chunks, chunk => String.trimEnd(chunk)),
            ''
          )
        );

  let parsed: Communication['parsed'] = null;

  if (communication.type === 'structured' && Predicate.isNotNull(communication.format)) {
    const result = decodeStructuredCommunication(communication.format, value, { yearBase: state.yearBase });

    if (Result.isFailure(result)) {
      for (const issue of result.failure) {
        fail(
          state,
          `${where(communication.lineNumber, communication.recordType)}: structured communication "${communication.format}", field "${
            issue.field
          }" ${issue.expected}, got "${issue.value}".`,
          issue.value,
          options
        );
      }
    } else {
      parsed = result.success;
    }
  }

  return { type: communication.type, format: communication.format, text: value, parsed };
};

const parseHeader = (state: ParseState, lineNumber: number, line: string, options: SchemaAST.ParseOptions): Header => ({
  lineNumber,
  creationDate: Option.getOrElse(dateField(state, lineNumber, '0', line, 6, 11, 'creation date', false, options), () => ''),
  bankIdentification: text(line, 12, 14),
  applicationCode: text(line, 15, 16),
  duplicate: at(line, 17) === 'D',
  fileReference: text(line, 25, 34),
  addressee: text(line, 35, 60),
  bic: text(line, 61, 71),
  companyId: text(line, 72, 82),
  separateApplicationCode: text(line, 84, 88),
  transactionReference: text(line, 89, 104),
  relatedReference: text(line, 105, 120),
  version: Option.getOrElse(integerField(state, lineNumber, '0', line, 128, 128, 'version code', options), () => 0),
});

const parseOldBalance = (state: ParseState, lineNumber: number, line: string, options: SchemaAST.ParseOptions): OldBalance => {
  const structure = accountStructureField(state, lineNumber, line, options);
  const sign = signField(state, lineNumber, '1', line, 43, 'old balance sign', options);
  const amount = amountField(state, lineNumber, '1', line, 44, 58, 'old balance', options);
  if (Option.isNone(sign) || Option.isNone(amount)) state.balancesReliable = false;

  return {
    lineNumber,
    // Positions 126-128: the coded statement sequence, increased by 1 for each file created (CODA §7.2/Annex I).
    statementNumber: text(line, 126, 128),
    account: accountField(state, lineNumber, '1', structure, at(line, 6, 42), options),
    balance: { sign: Option.getOrElse(sign, () => 'credit'), amount: Option.getOrElse(amount, () => 0) },
    date: Option.getOrElse(dateField(state, lineNumber, '1', line, 59, 64, 'old balance date', false, options), () => ''),
    accountHolderName: text(line, 65, 90),
    accountDescription: text(line, 91, 125),
  };
};

const parseNewBalance = (
  state: ParseState,
  lineNumber: number,
  line: string,
  structure: CodaAccountStructure,
  options: SchemaAST.ParseOptions
): NewBalance => {
  const sign = signField(state, lineNumber, '8', line, 42, 'new balance sign', options);
  const amount = amountField(state, lineNumber, '8', line, 43, 57, 'new balance', options);
  if (Option.isNone(sign) || Option.isNone(amount)) state.balancesReliable = false;

  return {
    lineNumber,
    // Positions 2-4: the paper statement sequence, which CODA allows to differ from record 1's coded sequence.
    statementNumber: text(line, 2, 4),
    account: accountField(state, lineNumber, '8', structure, at(line, 5, 41), options),
    balance: { sign: Option.getOrElse(sign, () => 'credit'), amount: Option.getOrElse(amount, () => 0) },
    date: Option.getOrElse(dateField(state, lineNumber, '8', line, 58, 63, 'new balance date', false, options), () => ''),
  };
};

const parseMovement = (state: ParseState, lineNumber: number, line: string, options: SchemaAST.ParseOptions): Option.Option<PendingMovement> => {
  const sequenceNumber = integerField(state, lineNumber, '2.1', line, 3, 6, 'sequence number', options);
  const detailNumber = integerField(state, lineNumber, '2.1', line, 7, 10, 'detail number', options);
  if (Option.isNone(sequenceNumber) || Option.isNone(detailNumber)) {
    state.totalsReliable = false;
    return Option.none();
  }

  const sign = signField(state, lineNumber, '2.1', line, 32, 'movement sign', options);
  const amount = amountField(state, lineNumber, '2.1', line, 33, 47, 'amount', options);
  if (Option.isNone(sign) || Option.isNone(amount)) {
    state.totalsReliable = false;
    return Option.none();
  }

  const communication = startCommunication(state, lineNumber, '2.1', line, 62, 63, 115, options);
  if (Option.isNone(communication)) {
    state.totalsReliable = false;
    return Option.none();
  }

  const globalisationCode = integerField(state, lineNumber, '2.1', line, 125, 125, 'globalisation code', options);

  if (detailNumber.value === 0) {
    if (sign.value === 'debit') state.debitTotalMilli += milli(amount.value);
    else state.creditTotalMilli += milli(amount.value);
  }

  return Option.some({
    lineNumber,
    sequenceNumber: sequenceNumber.value,
    detailNumber: detailNumber.value,
    bankReference: text(line, 11, 31),
    sign: sign.value,
    amount: amount.value,
    valueDate: Option.getOrNull(dateField(state, lineNumber, '2.1', line, 48, 53, 'value date', true, options)),
    transactionCode: text(line, 54, 61),
    communication: communication.value,
    entryDate: Option.getOrElse(dateField(state, lineNumber, '2.1', line, 116, 121, 'entry date', false, options), () => ''),
    statementNumber: text(line, 122, 124),
    globalisationCode: globalisationCode.pipe(
      Option.filter(code => code !== 0),
      Option.getOrNull
    ),
    customerReference: '',
    counterpartyBic: '',
    rTransactionType: null,
    returnReasonCode: '',
    categoryPurpose: '',
    purpose: '',
    counterpartyAccount: '',
    counterpartyName: '',
    information: [],
  });
};

const parseInformation = (
  state: ParseState,
  lineNumber: number,
  line: string,
  sequenceNumber: number,
  detailNumber: number,
  options: SchemaAST.ParseOptions
): Option.Option<PendingInformation> => {
  const communication = startCommunication(state, lineNumber, '3.1', line, 40, 41, 113, options);
  if (Option.isNone(communication)) return Option.none();

  return Option.some({
    lineNumber,
    sequenceNumber,
    detailNumber,
    bankReference: text(line, 11, 31),
    transactionCode: text(line, 32, 39),
    communication: communication.value,
  });
};

const validateMultipleFileCode = (
  state: ParseState,
  lineNumber: number,
  line: string,
  multipleFileCode: Option.Option<number>,
  options: SchemaAST.ParseOptions
): void => {
  if (Option.isSome(multipleFileCode) && multipleFileCode.value !== 1 && multipleFileCode.value !== 2) {
    fail(state, `${where(lineNumber, '9')}: field "multiple file code" must be 1 or 2, got "${at(line, 128)}".`, at(line, 128), options);
  }
};

const validateTrailerRecordCount = (
  state: ParseState,
  lineNumber: number,
  recordCount: Option.Option<number>,
  options: SchemaAST.ParseOptions
): void => {
  if (Option.isSome(recordCount) && recordCount.value !== state.countedRecords) {
    fail(
      state,
      `${where(lineNumber, '9')}: trailer reports ${recordCount.value} countable record(s), but the file contains ${state.countedRecords}.`,
      recordCount.value,
      options
    );
  }
};

const validateTrailerTotals = (
  state: ParseState,
  lineNumber: number,
  debitTotal: Option.Option<number>,
  creditTotal: Option.Option<number>,
  options: SchemaAST.ParseOptions
): void => {
  if (!state.totalsReliable || Option.isNone(debitTotal) || Option.isNone(creditTotal)) return;

  if (milli(debitTotal.value) !== state.debitTotalMilli) {
    fail(
      state,
      `${where(lineNumber, '9')}: trailer debit total is ${formatAmount(debitTotal.value)}, but detail-0000 movements sum to ${formatAmount(
        state.debitTotalMilli / 1000
      )}.`,
      debitTotal.value,
      options
    );
  }

  if (milli(creditTotal.value) !== state.creditTotalMilli) {
    fail(
      state,
      `${where(lineNumber, '9')}: trailer credit total is ${formatAmount(creditTotal.value)}, but detail-0000 movements sum to ${formatAmount(
        state.creditTotalMilli / 1000
      )}.`,
      creditTotal.value,
      options
    );
  }
};

const parseTrailer = (state: ParseState, lineNumber: number, line: string, options: SchemaAST.ParseOptions, validateTrailer: boolean): Trailer => {
  const recordCount = integerField(state, lineNumber, '9', line, 17, 22, 'record count', options);
  const debitTotal = amountField(state, lineNumber, '9', line, 23, 37, 'debit total', options);
  const creditTotal = amountField(state, lineNumber, '9', line, 38, 52, 'credit total', options);
  const multipleFileCode = integerField(state, lineNumber, '9', line, 128, 128, 'multiple file code', options);

  if (validateTrailer) {
    validateMultipleFileCode(state, lineNumber, line, multipleFileCode, options);
    validateTrailerRecordCount(state, lineNumber, recordCount, options);
    validateTrailerTotals(state, lineNumber, debitTotal, creditTotal, options);
  }

  return {
    lineNumber,
    recordCount: Option.getOrElse(recordCount, () => 0),
    debitTotal: Option.getOrElse(debitTotal, () => 0),
    creditTotal: Option.getOrElse(creditTotal, () => 0),
    multipleFileCode: Option.getOrElse(multipleFileCode, () => 0),
  };
};

type StatementParseResult = Result.Result<Document, ReadonlyArray<SchemaIssue.Issue>>;

interface ContinuationState {
  saw2: boolean;
  saw3: boolean;
}

interface StatementContext {
  state: ParseState;
  options: SchemaAST.ParseOptions;
  validateTrailer: boolean;
  header: Header | null;
  oldBalance: OldBalance | null;
  newBalance: NewBalance | null;
  trailer: Trailer | null;
  sawRecord8: boolean;
  movements: Array<PendingMovement>;
  lastMovementKey: { readonly sequenceNumber: number; readonly detailNumber: number } | null;
  movementsByKey: MutableHashMap.MutableHashMap<string, PendingMovement>;
  movementsBySequence: MutableHashMap.MutableHashMap<number, PendingMovement>;
  movementContinuations: MutableHashMap.MutableHashMap<string, ContinuationState>;
  lastInformationByKey: MutableHashMap.MutableHashMap<string, PendingInformation>;
  informationContinuations: MutableHashMap.MutableHashMap<string, ContinuationState>;
  seenInformationStarters: MutableHashMap.MutableHashMap<string, boolean>;
  starterDetailBySequence: MutableHashMap.MutableHashMap<number, number>;
  freeCommunicationChunks: MutableHashMap.MutableHashMap<number, Array<string>>;
  freeCommunicationLastDetail: MutableHashMap.MutableHashMap<number, number>;
}

const makeStatementContext = (yearBase: number, options: SchemaAST.ParseOptions, validateTrailer: boolean): StatementContext => ({
  state: makeState(yearBase),
  options,
  validateTrailer,
  header: null,
  oldBalance: null,
  newBalance: null,
  trailer: null,
  sawRecord8: false,
  movements: [],
  lastMovementKey: null,
  movementsByKey: MutableHashMap.empty(),
  movementsBySequence: MutableHashMap.empty(),
  movementContinuations: MutableHashMap.empty(),
  lastInformationByKey: MutableHashMap.empty(),
  informationContinuations: MutableHashMap.empty(),
  seenInformationStarters: MutableHashMap.empty(),
  starterDetailBySequence: MutableHashMap.empty(),
  freeCommunicationChunks: MutableHashMap.empty(),
  freeCommunicationLastDetail: MutableHashMap.empty(),
});

// Records 2.1 and 3.1 both start a detail for their sequence number (spec section 6), so each raises the
// highest starter detail seen for that sequence; record 4 details are tracked separately by sequence too.
const noteStarterDetail = (context: StatementContext, sequenceNumber: number, detailNumber: number): void => {
  const current = MutableHashMap.get(context.starterDetailBySequence, sequenceNumber);
  if (Option.isNone(current) || detailNumber > current.value) {
    MutableHashMap.set(context.starterDetailBySequence, sequenceNumber, detailNumber);
  }
};

const continuationStateFor = (map: MutableHashMap.MutableHashMap<string, ContinuationState>, key: string): ContinuationState => {
  const existing = MutableHashMap.get(map, key);
  if (Option.isSome(existing)) return existing.value;
  const created: ContinuationState = { saw2: false, saw3: false };
  MutableHashMap.set(map, key, created);
  return created;
};

const handleHeader = (context: StatementContext, lineNumber: number, line: string, index: number): void => {
  if (Predicate.isNotNull(context.header)) {
    fail(context.state, `${where(lineNumber, '0')}: duplicate header record 0.`, line, context.options);
    return;
  }
  if (index !== 0) {
    fail(context.state, `${where(lineNumber, '0')}: header record 0 must be the first record of its statement.`, line, context.options);
  }
  context.header = parseHeader(context.state, lineNumber, line, context.options);
};

const handleOldBalance = (context: StatementContext, lineNumber: number, line: string): void => {
  if (Predicate.isNotNull(context.oldBalance)) {
    fail(context.state, `${where(lineNumber, '1')}: duplicate old balance record 1.`, line, context.options);
    return;
  }
  if (context.movements.length > 0 || Predicate.isNotNull(context.newBalance)) {
    fail(context.state, `${where(lineNumber, '1')}: old balance record 1 must precede all movements and the new balance.`, line, context.options);
  }
  context.oldBalance = parseOldBalance(context.state, lineNumber, line, context.options);
};

const handleNewBalance = (context: StatementContext, lineNumber: number, line: string): void => {
  context.sawRecord8 = true;
  if (Predicate.isNotNull(context.newBalance)) {
    fail(context.state, `${where(lineNumber, '8')}: duplicate new balance record 8.`, line, context.options);
    return;
  }
  if (Predicate.isNull(context.oldBalance)) {
    fail(context.state, `${where(lineNumber, '8')}: new balance record 8 must follow the old balance record 1.`, line, context.options);
    return;
  }
  context.newBalance = parseNewBalance(context.state, lineNumber, line, context.oldBalance.account.structure, context.options);

  // Record 8 carries no structure digit (it inherits record 1's); header record 0 carries no reporting account,
  // so continuity here is the account number and currency repeating the old balance's.
  const expected = context.oldBalance.account;
  const actual = context.newBalance.account;
  if (actual.number !== expected.number) {
    fail(
      context.state,
      `${where(lineNumber, '8')}: field "account number" is "${actual.number}", but the old balance record specifies "${expected.number}".`,
      actual.number,
      context.options
    );
  }
  if (actual.currency !== expected.currency) {
    fail(
      context.state,
      `${where(lineNumber, '8')}: field "currency" is "${actual.currency ?? ''}", but the old balance record specifies "${expected.currency ?? ''}".`,
      actual.currency,
      context.options
    );
  }
};

const handleFreeCommunication = (context: StatementContext, lineNumber: number, line: string): void => {
  if (!context.sawRecord8) {
    fail(context.state, `${where(lineNumber, '4')}: free communication record 4 must follow the new balance record 8.`, line, context.options);
  }

  const sequenceNumber = integerField(context.state, lineNumber, '4', line, 3, 6, 'sequence number', context.options);
  const detailNumber = integerField(context.state, lineNumber, '4', line, 7, 10, 'detail number', context.options);
  if (Option.isNone(sequenceNumber) || Option.isNone(detailNumber)) return;

  // The first detail seen for a sequence sets the base (some bank files start above 0); later details must
  // increase by one, so a repeated or swapped detail is rejected instead of duplicating free text.
  const lastDetail = MutableHashMap.get(context.freeCommunicationLastDetail, sequenceNumber.value);
  if (Option.isSome(lastDetail) && detailNumber.value !== lastDetail.value + 1) {
    const expected = lastDetail.value + 1;
    fail(
      context.state,
      detailNumber.value <= lastDetail.value
        ? `${where(lineNumber, '4')}: duplicate or out-of-order free communication record 4 with sequence number ${sequenceNumber.value} and detail number ${detailNumber.value}; expected detail number ${expected}.`
        : `${where(lineNumber, '4')}: out-of-order free communication record 4 with sequence number ${sequenceNumber.value} and detail number ${detailNumber.value}; expected detail number ${expected}.`,
      line,
      context.options
    );
    return;
  }
  MutableHashMap.set(context.freeCommunicationLastDetail, sequenceNumber.value, detailNumber.value);

  const chunks = MutableHashMap.get(context.freeCommunicationChunks, sequenceNumber.value);
  if (Option.isNone(chunks)) {
    MutableHashMap.set(context.freeCommunicationChunks, sequenceNumber.value, [at(line, 33, 112)]);
  } else {
    chunks.value.push(at(line, 33, 112));
  }
};

const handleTrailer = (context: StatementContext, lineNumber: number, line: string): void => {
  context.trailer = parseTrailer(context.state, lineNumber, line, context.options, context.validateTrailer);
};

const checkMovementOrder = (context: StatementContext, lineNumber: number, line: string, recordType: string): void => {
  if (Predicate.isNull(context.oldBalance)) {
    fail(
      context.state,
      `${where(lineNumber, recordType)}: movement record ${recordType} must follow the old balance record 1.`,
      line,
      context.options
    );
  }
  if (Predicate.isNotNull(context.newBalance)) {
    fail(
      context.state,
      `${where(lineNumber, recordType)}: movement record ${recordType} must precede the new balance record 8.`,
      line,
      context.options
    );
  }
};

interface MovementKey {
  readonly sequenceNumber: number;
  readonly detailNumber: number;
}

// CODA §6: sequence numbers increase per movement and detail numbers within one. The only decreases allowed are the
// documented resets: sequence 9999 restarts at 0000/0001 (detail back at 0000), and detail 9999 restarts at 0000.
const isMovementOutOfOrder = (previous: MovementKey, movement: MovementKey): boolean => {
  if (movement.sequenceNumber < previous.sequenceNumber) {
    const sequenceResets =
      previous.sequenceNumber === 9999 && (movement.sequenceNumber === 0 || movement.sequenceNumber === 1) && movement.detailNumber === 0;
    return !sequenceResets;
  }
  if (movement.sequenceNumber === previous.sequenceNumber) {
    if (previous.detailNumber === 9999) return movement.detailNumber !== 0;
    return movement.detailNumber <= previous.detailNumber;
  }
  return false;
};

// Duplicate 2.1 keys are rejected in addMovement before this check runs, so an equal sequence/detail key reports the
// duplicate message only; this check covers decreasing keys (and out-of-order details within one sequence).
const validateMovementSequence = (context: StatementContext, lineNumber: number, movement: PendingMovement): void => {
  const previous = context.lastMovementKey;
  if (Predicate.isNotNull(previous) && isMovementOutOfOrder(previous, movement)) {
    fail(
      context.state,
      `${where(lineNumber, '2.1')}: movement sequence number ${movement.sequenceNumber} detail number ${movement.detailNumber} is out of order; movements must follow sequence number ${previous.sequenceNumber} detail number ${previous.detailNumber}.`,
      detailKey(movement.sequenceNumber, movement.detailNumber),
      context.options
    );
  }
  context.lastMovementKey = { sequenceNumber: movement.sequenceNumber, detailNumber: movement.detailNumber };
};

const addMovement = (context: StatementContext, lineNumber: number, line: string): void => {
  const movement = parseMovement(context.state, lineNumber, line, context.options);
  if (Option.isNone(movement)) return;

  const key = detailKey(movement.value.sequenceNumber, movement.value.detailNumber);
  if (MutableHashMap.has(context.movementsByKey, key)) {
    fail(
      context.state,
      `${where(lineNumber, '2.1')}: duplicate movement record 2.1 with sequence number ${movement.value.sequenceNumber} and detail number ${movement.value.detailNumber}.`,
      line,
      context.options
    );
    // parseMovement already added a detail-0000 amount to the trailer totals; undo it for the rejected copy.
    if (movement.value.detailNumber === 0) {
      if (movement.value.sign === 'debit') context.state.debitTotalMilli -= milli(movement.value.amount);
      else context.state.creditTotalMilli -= milli(movement.value.amount);
    }
    return;
  }

  validateMovementSequence(context, lineNumber, movement.value);

  context.movements.push(movement.value);
  MutableHashMap.set(context.movementsByKey, key, movement.value);
  MutableHashMap.set(context.movementsBySequence, movement.value.sequenceNumber, movement.value);
  noteStarterDetail(context, movement.value.sequenceNumber, movement.value.detailNumber);
};

const applyMovementDetails = (movement: PendingMovement, line: string): void => {
  movement.communication.chunks.push(at(line, 11, 63));
  movement.customerReference = text(line, 64, 98);
  movement.counterpartyBic = text(line, 99, 109);
  movement.rTransactionType = text(line, 113) || null;
  movement.returnReasonCode = text(line, 114, 117);
  movement.categoryPurpose = text(line, 118, 121);
  movement.purpose = text(line, 122, 125);
};

const applyCounterparty = (movement: PendingMovement, line: string): void => {
  movement.counterpartyAccount = text(line, 11, 47);
  movement.counterpartyName = text(line, 48, 82);
  movement.communication.chunks.push(at(line, 83, 125));
};

const extendMovement = (context: StatementContext, lineNumber: number, line: string, articleCode: string, recordType: string): void => {
  const sequenceNumber = integerField(context.state, lineNumber, recordType, line, 3, 6, 'sequence number', context.options);
  const detailNumber = integerField(context.state, lineNumber, recordType, line, 7, 10, 'detail number', context.options);
  if (Option.isNone(sequenceNumber) || Option.isNone(detailNumber)) return;

  const found = MutableHashMap.get(context.movementsByKey, detailKey(sequenceNumber.value, detailNumber.value));
  if (Option.isNone(found)) {
    fail(
      context.state,
      `${where(lineNumber, recordType)}: no movement record 2.1 with sequence number ${sequenceNumber.value} and detail number ${detailNumber.value} precedes this record.`,
      line,
      context.options
    );
    return;
  }

  const continuations = continuationStateFor(context.movementContinuations, detailKey(sequenceNumber.value, detailNumber.value));
  if (articleCode === '2') {
    if (continuations.saw2) {
      fail(
        context.state,
        `${where(lineNumber, recordType)}: duplicate record 2.2 for movement with sequence number ${sequenceNumber.value} and detail number ${detailNumber.value}.`,
        line,
        context.options
      );
      return;
    }
    continuations.saw2 = true;
    applyMovementDetails(found.value, line);
    return;
  }

  if (continuations.saw3) {
    fail(
      context.state,
      `${where(lineNumber, recordType)}: duplicate record 2.3 for movement with sequence number ${sequenceNumber.value} and detail number ${detailNumber.value}.`,
      line,
      context.options
    );
    return;
  }
  if (!continuations.saw2) {
    fail(
      context.state,
      `${where(lineNumber, recordType)}: record 2.3 for movement with sequence number ${sequenceNumber.value} and detail number ${detailNumber.value} must follow record 2.2.`,
      line,
      context.options
    );
    return;
  }
  continuations.saw3 = true;
  applyCounterparty(found.value, line);
};

const handleMovement = (context: StatementContext, lineNumber: number, line: string): void => {
  const articleCode = at(line, 2);
  const recordType = `2.${articleCode}`;

  if (articleCode === '1' || articleCode === '2' || articleCode === '3') {
    checkMovementOrder(context, lineNumber, line, recordType);
  }

  if (articleCode === '1') {
    addMovement(context, lineNumber, line);
    return;
  }

  if (articleCode === '2' || articleCode === '3') {
    extendMovement(context, lineNumber, line, articleCode, recordType);
    return;
  }

  fail(context.state, `${where(lineNumber, '2')}: unknown article code "${articleCode}". Expected 1, 2 or 3.`, articleCode, context.options);
};

const addInformation = (
  context: StatementContext,
  lineNumber: number,
  line: string,
  sequenceNumber: number,
  detailNumber: number,
  recordType: string
): void => {
  const key = detailKey(sequenceNumber, detailNumber);
  if (MutableHashMap.has(context.seenInformationStarters, key)) {
    fail(
      context.state,
      `${where(lineNumber, recordType)}: duplicate information record 3.1 with sequence number ${sequenceNumber} and detail number ${detailNumber}.`,
      line,
      context.options
    );
    return;
  }
  const movementForSequence = MutableHashMap.get(context.movementsBySequence, sequenceNumber);
  const exactMovement = MutableHashMap.get(context.movementsByKey, key);
  // A 3.1 detail number either repeats a movement detail for its sequence, or is the next starter
  // detail after the highest 2.1/3.1 detail seen for that sequence (spec section 6); anything else
  // (for example 0099 after detail 0000) matches no movement and must not attach by sequence alone.
  const highestStarter = MutableHashMap.get(context.starterDetailBySequence, sequenceNumber);
  const expectedNextDetail = Option.map(highestStarter, Number.increment);
  const isNextStarter = Option.exists(expectedNextDetail, next => next === detailNumber);

  if (Option.isNone(movementForSequence)) {
    fail(
      context.state,
      `${where(lineNumber, recordType)}: no movement record 2.1 with sequence number ${sequenceNumber} and detail number ${detailNumber} precedes this information record.`,
      line,
      context.options
    );
    return;
  }

  if (Option.isNone(exactMovement) && !isNextStarter) {
    fail(
      context.state,
      `${where(lineNumber, recordType)}: information record 3.1 with sequence number ${sequenceNumber} and detail number ${detailNumber} matches no movement record 2.1 detail and is not the next detail number ${Option.getOrElse(
        expectedNextDetail,
        () => detailNumber
      )} for that sequence.`,
      line,
      context.options
    );
    return;
  }

  // Record the accepted starter only after validation passes, so a rejected 3.1 detail cannot raise the
  // sequence's highest starter detail and cascade false errors onto later legitimate 3.1 records.
  MutableHashMap.set(context.seenInformationStarters, key, true);
  noteStarterDetail(context, sequenceNumber, detailNumber);

  const information = parseInformation(context.state, lineNumber, line, sequenceNumber, detailNumber, context.options);
  if (Option.isNone(information)) return;

  const found = Option.isSome(exactMovement) ? exactMovement : movementForSequence;
  found.value.information.push(information.value);
  MutableHashMap.set(context.lastInformationByKey, key, information.value);
};

const extendInformation = (
  context: StatementContext,
  lineNumber: number,
  line: string,
  articleCode: string,
  sequenceNumber: number,
  detailNumber: number,
  recordType: string
): void => {
  const found = MutableHashMap.get(context.lastInformationByKey, detailKey(sequenceNumber, detailNumber));
  if (Option.isNone(found)) {
    fail(
      context.state,
      `${where(lineNumber, recordType)}: no information record 3.1 with sequence number ${sequenceNumber} and detail number ${detailNumber} precedes this continuation record.`,
      line,
      context.options
    );
    return;
  }

  const continuations = continuationStateFor(context.informationContinuations, detailKey(sequenceNumber, detailNumber));
  if (articleCode === '2') {
    if (continuations.saw2) {
      fail(
        context.state,
        `${where(lineNumber, recordType)}: duplicate record 3.2 for information record with sequence number ${sequenceNumber} and detail number ${detailNumber}.`,
        line,
        context.options
      );
      return;
    }
    continuations.saw2 = true;
  } else {
    if (continuations.saw3) {
      fail(
        context.state,
        `${where(lineNumber, recordType)}: duplicate record 3.3 for information record with sequence number ${sequenceNumber} and detail number ${detailNumber}.`,
        line,
        context.options
      );
      return;
    }
    if (!continuations.saw2) {
      fail(
        context.state,
        `${where(lineNumber, recordType)}: record 3.3 for information record with sequence number ${sequenceNumber} and detail number ${detailNumber} must follow record 3.2.`,
        line,
        context.options
      );
      return;
    }
    continuations.saw3 = true;
  }

  found.value.communication.chunks.push(articleCode === '2' ? at(line, 11, 115) : at(line, 11, 100));
};

const handleInformation = (context: StatementContext, lineNumber: number, line: string): void => {
  const articleCode = at(line, 2);
  if (articleCode !== '1' && articleCode !== '2' && articleCode !== '3') {
    fail(context.state, `${where(lineNumber, '3')}: unknown article code "${articleCode}". Expected 1, 2 or 3.`, articleCode, context.options);
    return;
  }

  const recordType = `3.${articleCode}`;
  const sequenceNumber = integerField(context.state, lineNumber, recordType, line, 3, 6, 'sequence number', context.options);
  const detailNumber = integerField(context.state, lineNumber, recordType, line, 7, 10, 'detail number', context.options);
  if (Option.isNone(sequenceNumber) || Option.isNone(detailNumber)) return;

  if (articleCode === '1') {
    addInformation(context, lineNumber, line, sequenceNumber.value, detailNumber.value, recordType);
    return;
  }

  extendInformation(context, lineNumber, line, articleCode, sequenceNumber.value, detailNumber.value, recordType);
};

type RecordHandler = (context: StatementContext, lineNumber: number, line: string, index: number) => void;

const RECORD_HANDLERS: Readonly<Record<RecordType, RecordHandler>> = {
  '0': handleHeader,
  '1': handleOldBalance,
  '2': handleMovement,
  '3': handleInformation,
  '4': handleFreeCommunication,
  '8': handleNewBalance,
  '9': handleTrailer,
};

const parseRecord = (context: StatementContext, lineNumber: number, line: string, index: number): void => {
  if (line.length !== RECORD_LENGTH) {
    fail(
      context.state,
      `Line ${lineNumber} (record ${at(line, 1) || 'unknown'}): expected ${RECORD_LENGTH} characters, got ${line.length}.`,
      line,
      context.options
    );
    if (at(line, 1) === '2' && at(line, 2) === '1') context.state.totalsReliable = false;
    return;
  }

  const rawRecordType = at(line, 1);
  const parsedRecordType = decodeRecordType(rawRecordType);
  if (Result.isFailure(parsedRecordType)) {
    fail(
      context.state,
      `Line ${lineNumber}: unknown record type "${rawRecordType}". Expected one of ${RECORD_TYPE_LIST}.`,
      rawRecordType,
      context.options
    );
    return;
  }

  const recordType = parsedRecordType.success;
  if (RECORD_TYPES[recordType].counted) context.state.countedRecords++;
  RECORD_HANDLERS[recordType](context, lineNumber, line, index);
};

const buildMovements = (context: StatementContext): Array<Movement> =>
  Array.map(context.movements, movement => ({
    ...movement,
    communication: finishCommunication(movement.communication, context.state, context.options),
    information: Array.map(movement.information, information => ({
      ...information,
      communication: finishCommunication(information.communication, context.state, context.options),
    })),
  }));

const buildFreeCommunications = (context: StatementContext): Array<FreeCommunication> =>
  context.freeCommunicationChunks.pipe(
    Array.fromIterable,
    Array.map(([sequenceNumber, chunks]) => ({
      sequenceNumber,
      text: String.trim(
        Array.join(
          Array.map(chunks, chunk => String.trimEnd(chunk)),
          ''
        )
      ),
    }))
  );

const signedMilli = (balance: OldBalance['balance']): number => (balance.sign === 'credit' ? milli(balance.amount) : -milli(balance.amount));

const validateContinuity = (context: StatementContext): void => {
  const { newBalance, oldBalance, state } = context;
  if (Predicate.isNull(newBalance)) return;

  // Movements (2.1 positions 122-124) and the new balance (8 positions 2-4) both carry the paper statement sequence,
  // so they must agree. Record 1's coded sequence (positions 126-128) is a different field and may differ per CODA.
  for (const movement of context.movements) {
    if (movement.statementNumber !== newBalance.statementNumber) {
      fail(
        state,
        `${where(movement.lineNumber, '2.1')}: field "statement number" is "${movement.statementNumber}", but the new balance record 8 specifies "${newBalance.statementNumber}".`,
        movement.statementNumber,
        context.options
      );
    }
  }

  if (Predicate.isNull(oldBalance)) return;
  validateBalanceEquation(context, oldBalance, newBalance);
};

const validateBalanceEquation = (context: StatementContext, oldBalance: OldBalance, newBalance: NewBalance): void => {
  const { state } = context;
  if (!state.totalsReliable || !state.balancesReliable) return;

  // CODA 7.2.1: in a separate-application file the old and new balances are zeroed out, so the equation cannot hold
  // there. Skip it only for a non-zero separate-application code with both balances zero, so malformed non-zero
  // separate-application files still fail.
  const header = context.header;
  const separateApplication = Predicate.isNotNull(header) && header.separateApplicationCode !== '' && header.separateApplicationCode !== '00000';
  if (separateApplication && oldBalance.balance.amount === 0 && newBalance.balance.amount === 0) return;

  const expectedMilli = signedMilli(oldBalance.balance) + state.creditTotalMilli - state.debitTotalMilli;
  const actualMilli = signedMilli(newBalance.balance);
  if (expectedMilli !== actualMilli) {
    fail(
      state,
      `${where(newBalance.lineNumber, '8')}: new balance is ${formatAmount(actualMilli / 1000)}, but old balance plus detail-0000 movements equals ${formatAmount(expectedMilli / 1000)}.`,
      newBalance.balance.amount,
      context.options
    );
  }
};

const reportMissingRecords = (context: StatementContext): void => {
  if (Predicate.isNull(context.header)) {
    fail(context.state, 'Missing required header record 0.', '', context.options);
  }

  if (Predicate.isNull(context.oldBalance)) {
    fail(context.state, 'Missing required old balance record 1.', '', context.options);
  }

  // CODA §2: an empty file consists of records 0, 1 and 9, while a file containing movements consists of at least
  // 0, 1, 2, 8 and 9. Record 8 is therefore mandatory only when movements are present, and an empty statement
  // without record 8 (newBalance null) is accepted by design.
  if (context.movements.length > 0 && !context.sawRecord8) {
    fail(context.state, 'Missing required new balance record 8 for a file containing movements.', '', context.options);
  }

  if (Predicate.isNull(context.trailer)) {
    fail(context.state, 'Missing required trailer record 9.', '', context.options);
  }
};

const finishStatement = (context: StatementContext): StatementParseResult => {
  const document: Document = {
    header: context.header,
    oldBalance: context.oldBalance,
    movements: buildMovements(context),
    newBalance: context.newBalance,
    freeCommunications: buildFreeCommunications(context),
    trailer: context.trailer,
  };

  validateContinuity(context);
  reportMissingRecords(context);

  if (context.state.errors.length > 0) return Result.fail(context.state.errors);
  return Result.succeed(document);
};

/**
 * @description Parses one logical statement (records 0 through 9) while collecting every problem it finds. On failure `errors` explains why.
 */
const parseStatement = (
  lines: ReadonlyArray<string>,
  startLineNumber: number,
  yearBase: number,
  options: SchemaAST.ParseOptions,
  validateTrailer: boolean
): StatementParseResult => {
  const context = makeStatementContext(yearBase, options, validateTrailer);

  for (const [index, line] of lines.entries()) {
    parseRecord(context, startLineNumber + index, line, index);
  }

  return finishStatement(context);
};

interface StatementBlock {
  lines: Array<string>;
  startLine: number;
}

const splitStatements = (lines: ReadonlyArray<string>): Array<StatementBlock> => {
  const blocks: Array<StatementBlock> = [];
  let start = 0;

  for (const [index, line] of lines.entries()) {
    if (line.length === RECORD_LENGTH && at(line, 1) === TRAILER_RECORD_TYPE) {
      blocks.push({ lines: lines.slice(start, index + 1), startLine: start + 1 });
      start = index + 1;
    }
  }

  if (start < lines.length || blocks.length === 0) {
    blocks.push({ lines: lines.slice(start), startLine: start + 1 });
  }

  return blocks;
};

/**
 * @description Parses a physical CODA file. A physical file may contain several logical statements; on success each is returned in file order. Every
 * problem found is collected on failure.
 */
const splitLines = (input: string): Array<string> => {
  const lines = Array.fromIterable(String.split(/\r?\n/)(String.replace(/^\uFEFF/, '')(input)));
  while (Option.exists(Array.last(lines), String.isEmpty)) lines.pop();
  return lines;
};

interface StatementResult {
  startLine: number;
  result: StatementParseResult;
}

const statementNumberIssue = (
  previous: Option.Option<string>,
  current: string,
  lineNumber: number,
  parseOptions: SchemaAST.ParseOptions
): Option.Option<SchemaIssue.Issue> => {
  const previousValue = previous.pipe(Option.flatMap(Number.parse));
  const currentValue = Number.parse(current);
  return Option.isSome(previousValue) && Option.isSome(currentValue) && currentValue.value <= previousValue.value
    ? Option.some(
        new SchemaIssue.InvalidValue(
          {
            message: `Line ${lineNumber} (record 1): statement number "${current}" does not increase over previous statement number "${Option.getOrElse(previous, () => '')}" for the same account.`,
          },
          current,
          parseOptions
        )
      )
    : Option.none();
};

// Record 1's coded statement sequence (positions 126-128) starts at 001 each year and increases by 1 for each file
// created, per CODA Annex I, so successive statements for the same account in one physical file must increase.
const collectStatementNumberIssues = (results: ReadonlyArray<StatementResult>, parseOptions: SchemaAST.ParseOptions): Array<SchemaIssue.Issue> => {
  const errors: Array<SchemaIssue.Issue> = [];
  const lastByAccount = new Map<string, string>();

  for (const { result } of results) {
    if (Result.isFailure(result)) continue;
    const oldBalance = result.success.oldBalance;
    if (Predicate.isNull(oldBalance)) continue;

    const account = oldBalance.account;
    const key = `${account.structure}:${account.number}:${account.currency ?? ''}`;
    const issue = statementNumberIssue(
      Option.fromUndefinedOr(lastByAccount.get(key)),
      oldBalance.statementNumber,
      oldBalance.lineNumber,
      parseOptions
    );
    if (Option.isSome(issue)) errors.push(issue.value);
    if (Option.isSome(Number.parse(oldBalance.statementNumber))) lastByAccount.set(key, oldBalance.statementNumber);
  }

  return errors;
};

const collectMultipleFileIssues = (results: ReadonlyArray<StatementResult>, parseOptions: SchemaAST.ParseOptions): Array<SchemaIssue.Issue> => {
  const errors: Array<SchemaIssue.Issue> = [];

  for (const [index, entry] of results.entries()) {
    const current = entry.result;
    if (Result.isFailure(current)) continue;

    const trailer = current.success.trailer;
    const next = results[index + 1];

    if (trailer?.multipleFileCode === 1 && Predicate.isUndefined(next)) {
      errors.push(
        new SchemaIssue.InvalidValue(
          { message: `Line ${trailer.lineNumber} (record 9): trailer says another file follows, but no further statement was found.` },
          trailer,
          parseOptions
        )
      );
    }

    if (trailer?.multipleFileCode === 2 && Predicate.isNotUndefined(next)) {
      errors.push(
        new SchemaIssue.InvalidValue(
          { message: `Line ${next.startLine} (record 0): a new statement starts after a trailer with multiple file code 2 (last file).` },
          next.startLine,
          parseOptions
        )
      );
    }
  }

  return errors;
};

// The curried overload passes its parse options through unchecked at runtime: every `ParseOptions` field is optional, so an object (or
// `undefined`) already satisfies the type, and the public overloads are what fix a caller's argument to that shape.
const isParseOptions = (value: unknown): value is SchemaAST.ParseOptions | undefined => value === undefined || Predicate.isObject(value);

const yearBaseOf = (options: unknown): number =>
  Predicate.isObject(options) && typeof options['yearBase'] === 'number' ? options['yearBase'] : DEFAULT_YEAR_BASE;

const validateTrailerOf = (options: unknown): boolean =>
  Predicate.isObject(options) && typeof options['validateTrailer'] === 'boolean' ? options['validateTrailer'] : true;

/**
 * @description Parses a physical CODA file. A physical file may contain several logical statements; on success each is returned in file order. Every
 * problem found is collected on failure.
 */
export function decodeCodaResult(
  options?: { readonly yearBase?: number; readonly validateTrailer?: boolean },
  parseOptions?: SchemaAST.ParseOptions
): (input: string) => Result.Result<ReadonlyArray<typeof CodaDocument.Encoded>, ReadonlyArray<SchemaIssue.Issue>>;
export function decodeCodaResult(
  input: string,
  options?: { readonly yearBase?: number; readonly validateTrailer?: boolean },
  parseOptions?: SchemaAST.ParseOptions
): Result.Result<ReadonlyArray<typeof CodaDocument.Encoded>, ReadonlyArray<SchemaIssue.Issue>>;
export function decodeCodaResult(
  inputOrOptions?: string | { readonly yearBase?: number; readonly validateTrailer?: boolean },
  optionsOrParseOptions?: { readonly yearBase?: number; readonly validateTrailer?: boolean } | SchemaAST.ParseOptions,
  maybeParseOptions?: SchemaAST.ParseOptions
):
  | Result.Result<ReadonlyArray<typeof CodaDocument.Encoded>, ReadonlyArray<SchemaIssue.Issue>>
  | ((input: string) => Result.Result<ReadonlyArray<typeof CodaDocument.Encoded>, ReadonlyArray<SchemaIssue.Issue>>) {
  if (typeof inputOrOptions !== 'string') {
    const options = inputOrOptions;
    const parseOptions = isParseOptions(optionsOrParseOptions) ? optionsOrParseOptions : undefined;
    return input => decodeCodaResult(input, options, parseOptions);
  }
  const input = inputOrOptions;
  const parseOptions = maybeParseOptions ?? {};
  const yearBase = yearBaseOf(optionsOrParseOptions);
  const validateTrailer = validateTrailerOf(optionsOrParseOptions);

  const results = Array.map(splitStatements(splitLines(input)), block => ({
    startLine: block.startLine,
    result: parseStatement(block.lines, block.startLine, yearBase, parseOptions, validateTrailer),
  }));

  const documents = Array.flatMap(results, ({ result }) => (Result.isSuccess(result) ? [result.success] : []));
  const errors = Array.flatMap(results, ({ result }) => (Result.isFailure(result) ? [...result.failure] : []));

  errors.push(...collectStatementNumberIssues(results, parseOptions));
  if (validateTrailer) errors.push(...collectMultipleFileIssues(results, parseOptions));

  return errors.length > 0 ? Result.fail(errors) : Result.succeed(documents);
}
