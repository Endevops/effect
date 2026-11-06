import type { SchemaAST } from 'effect';

import { Array, Match, MutableHashMap, Number, Option, Predicate, Result, Schema, SchemaIssue, String } from 'effect';

import type { CodaAccountStructure, CodaSign } from './schema.ts';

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
import {
  CodaAccount,
  CodaAmount,
  CodaCommunication,
  CodaDocument,
  CodaFreeCommunication,
  CodaHeader,
  CodaInformation,
  CodaMovement,
  CodaNewBalance,
  CodaOldBalance,
  CodaTrailer,
} from './schema.ts';
import { StructuredDecodeOptions, decodeStructuredCommunication } from './structured.ts';

const RECORD_LENGTH = 128;
const TRAILER_RECORD_TYPE = '9';

// Record types that exist, and whether they count toward trailer record 9 record count.
const RECORD_TYPE_KEYS = ['0', '1', '2', '3', '4', '8', '9'] as const;
const RecordType = Schema.Literals(RECORD_TYPE_KEYS);
type RecordType = typeof RecordType.Type;

const RECORD_TYPES: Readonly<Record<RecordType, { readonly counted: boolean }>> = {
  '0': { counted: false },
  '1': { counted: true },
  '2': { counted: true },
  '3': { counted: true },
  '4': { counted: false },
  '8': { counted: true },
  '9': { counted: false },
};

const RECORD_TYPE_LIST = Array.join(RECORD_TYPE_KEYS, ', ');

interface ParseState {
  errors: Array<SchemaIssue.Issue>;
  yearBase: number;
  countedRecords: number;
  debitTotalMilli: number;
  creditTotalMilli: number;
  totalsReliable: boolean;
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
): number | null => {
  const value = at(line, start, end);
  const parsed = decodeField(Digits, value, options);
  if (Result.isFailure(parsed)) {
    fail(state, `${where(lineNumber, recordType)}: field "${field}" must contain digits only, got "${value}".`, value, options);
    return null;
  }
  return parsed.success;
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
): number | null => {
  const value = at(line, start, end);
  const parsed = decodeField(AmountDigits, value, options);
  if (Result.isFailure(parsed)) {
    fail(state, `${where(lineNumber, recordType)}: field "${field}" must be 15 digits (12 digits and 3 decimals), got "${value}".`, value, options);
    return null;
  }
  return parsed.success / 1000;
};

const signField = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  line: string,
  position: number,
  field: string,
  options: SchemaAST.ParseOptions
): CodaSign | null => {
  const value = at(line, position);
  const parsed = decodeField(CodaSignDigit, value, options);
  if (Result.isFailure(parsed)) {
    fail(state, `${where(lineNumber, recordType)}: field "${field}" must be "0" (credit) or "1" (debit), got "${value}".`, value, options);
    return null;
  }
  return parsed.success;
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
): string | null => {
  const value = at(line, start, end);
  if (allowZero && value === '000000') return null;

  const parsed = decodeField(CodaDate(state.yearBase), value, options);
  if (Result.isFailure(parsed)) {
    fail(state, `${where(lineNumber, recordType)}: field "${field}" ${parsed.failure}, got "${value}".`, value, options);
    return null;
  }

  return parsed.success;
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

const accountField = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  structure: CodaAccountStructure,
  raw: string,
  options: SchemaAST.ParseOptions
): CodaAccount => {
  const layout = ACCOUNT_LAYOUTS[structure];
  const number = String.trim(String.slice(...layout.number)(raw));
  const currency = String.trim(String.slice(...layout.currency)(raw)) || null;

  if (number === '') {
    fail(state, `${where(lineNumber, recordType)}: field "account number" is empty.`, number, options);
  } else if (layout.belgianNumber === true) {
    const parsed = decodeField(BelgianAccountNumber, number, options);
    if (Result.isFailure(parsed)) {
      fail(state, `${where(lineNumber, recordType)}: field "account number" ${parsed.failure}, got "${number}".`, number, options);
    }
  }

  if (Predicate.isNotNull(currency)) {
    const parsed = decodeField(Currency, currency, options);
    if (Result.isFailure(parsed)) {
      fail(state, `${where(lineNumber, recordType)}: field "currency" ${parsed.failure}, got "${currency}".`, currency, options);
    }
  }

  return new CodaAccount({ structure, number, currency });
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
): PendingCommunication | null => {
  const type = at(line, typePosition);
  const zone = at(line, start, end);

  if (type === '0') {
    return { lineNumber, recordType, type: 'unstructured', format: null, chunks: [zone] };
  }

  if (type === '1') {
    const format = String.trim(String.slice(0, 3)(zone));
    const parsed = decodeField(CommunicationFormat, format, options);
    if (Result.isFailure(parsed)) {
      fail(state, `${where(lineNumber, recordType)}: field "communication format" ${parsed.failure}, got "${format}".`, format, options);
    }
    return { lineNumber, recordType, type: 'structured', format, chunks: [String.slice(3)(zone)] };
  }

  fail(
    state,
    `${where(lineNumber, recordType)}: field "communication type" must be "0" (unstructured) or "1" (structured), got "${type}".`,
    type,
    options
  );
  return null;
};

const finishCommunication = (communication: PendingCommunication, state: ParseState, options: SchemaAST.ParseOptions): CodaCommunication => {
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

  let parsed: CodaCommunication['parsed'] = null;

  if (communication.type === 'structured' && Predicate.isNotNull(communication.format)) {
    const result = decodeStructuredCommunication(communication.format, value, new StructuredDecodeOptions({ yearBase: state.yearBase }));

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

  return new CodaCommunication({ type: communication.type, format: communication.format, text: value, parsed });
};

const parseHeader = (state: ParseState, lineNumber: number, line: string, options: SchemaAST.ParseOptions): CodaHeader =>
  new CodaHeader({
    lineNumber,
    creationDate: dateField(state, lineNumber, '0', line, 6, 11, 'creation date', false, options) ?? '',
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
    version: integerField(state, lineNumber, '0', line, 128, 128, 'version code', options) ?? 0,
  });

const parseOldBalance = (state: ParseState, lineNumber: number, line: string, options: SchemaAST.ParseOptions): CodaOldBalance => {
  const structure = accountStructureField(state, lineNumber, line, options);

  return new CodaOldBalance({
    lineNumber,
    statementNumber: text(line, 126, 128),
    account: accountField(state, lineNumber, '1', structure, at(line, 6, 42), options),
    balance: new CodaAmount({
      sign: signField(state, lineNumber, '1', line, 43, 'old balance sign', options) ?? 'credit',
      amount: amountField(state, lineNumber, '1', line, 44, 58, 'old balance', options) ?? 0,
    }),
    date: dateField(state, lineNumber, '1', line, 59, 64, 'old balance date', false, options) ?? '',
    accountHolderName: text(line, 65, 90),
    accountDescription: text(line, 91, 125),
  });
};

const parseNewBalance = (
  state: ParseState,
  lineNumber: number,
  line: string,
  structure: CodaAccountStructure,
  options: SchemaAST.ParseOptions
): CodaNewBalance =>
  new CodaNewBalance({
    lineNumber,
    statementNumber: text(line, 2, 4),
    account: accountField(state, lineNumber, '8', structure, at(line, 5, 41), options),
    balance: new CodaAmount({
      sign: signField(state, lineNumber, '8', line, 42, 'new balance sign', options) ?? 'credit',
      amount: amountField(state, lineNumber, '8', line, 43, 57, 'new balance', options) ?? 0,
    }),
    date: dateField(state, lineNumber, '8', line, 58, 63, 'new balance date', false, options) ?? '',
  });

const parseMovement = (state: ParseState, lineNumber: number, line: string, options: SchemaAST.ParseOptions): PendingMovement | null => {
  const sequenceNumber = integerField(state, lineNumber, '2.1', line, 3, 6, 'sequence number', options);
  const detailNumber = integerField(state, lineNumber, '2.1', line, 7, 10, 'detail number', options);
  if (Predicate.isNull(sequenceNumber) || Predicate.isNull(detailNumber)) {
    state.totalsReliable = false;
    return null;
  }

  const sign = signField(state, lineNumber, '2.1', line, 32, 'movement sign', options);
  const amount = amountField(state, lineNumber, '2.1', line, 33, 47, 'amount', options);
  if (Predicate.isNull(sign) || Predicate.isNull(amount)) {
    state.totalsReliable = false;
    return null;
  }

  const communication = startCommunication(state, lineNumber, '2.1', line, 62, 63, 115, options);
  if (Predicate.isNull(communication)) {
    state.totalsReliable = false;
    return null;
  }

  const globalisationCode = integerField(state, lineNumber, '2.1', line, 125, 125, 'globalisation code', options);

  if (detailNumber === 0) {
    if (sign === 'debit') state.debitTotalMilli += milli(amount);
    else state.creditTotalMilli += milli(amount);
  }

  return {
    lineNumber,
    sequenceNumber,
    detailNumber,
    bankReference: text(line, 11, 31),
    sign,
    amount,
    valueDate: dateField(state, lineNumber, '2.1', line, 48, 53, 'value date', true, options),
    transactionCode: text(line, 54, 61),
    communication,
    entryDate: dateField(state, lineNumber, '2.1', line, 116, 121, 'entry date', false, options) ?? '',
    statementNumber: text(line, 122, 124),
    globalisationCode: globalisationCode === 0 ? null : globalisationCode,
    customerReference: '',
    counterpartyBic: '',
    rTransactionType: null,
    returnReasonCode: '',
    categoryPurpose: '',
    purpose: '',
    counterpartyAccount: '',
    counterpartyName: '',
    information: [],
  };
};

const parseInformation = (
  state: ParseState,
  lineNumber: number,
  line: string,
  sequenceNumber: number,
  detailNumber: number,
  options: SchemaAST.ParseOptions
): PendingInformation | null => {
  const communication = startCommunication(state, lineNumber, '3.1', line, 40, 41, 113, options);
  if (Predicate.isNull(communication)) return null;

  return { lineNumber, sequenceNumber, detailNumber, bankReference: text(line, 11, 31), transactionCode: text(line, 32, 39), communication };
};

const parseTrailer = (
  state: ParseState,
  lineNumber: number,
  line: string,
  options: SchemaAST.ParseOptions,
  validateTrailer: boolean
): CodaTrailer => {
  const recordCount = integerField(state, lineNumber, '9', line, 17, 22, 'record count', options);
  const debitTotal = amountField(state, lineNumber, '9', line, 23, 37, 'debit total', options);
  const creditTotal = amountField(state, lineNumber, '9', line, 38, 52, 'credit total', options);
  const multipleFileCode = integerField(state, lineNumber, '9', line, 128, 128, 'multiple file code', options);

  if (validateTrailer) {
    if (Predicate.isNotNull(multipleFileCode) && multipleFileCode !== 1 && multipleFileCode !== 2) {
      fail(state, `${where(lineNumber, '9')}: field "multiple file code" must be 1 or 2, got "${at(line, 128)}".`, at(line, 128), options);
    }

    if (Predicate.isNotNull(recordCount) && recordCount !== state.countedRecords) {
      fail(
        state,
        `${where(lineNumber, '9')}: trailer reports ${recordCount} countable record(s), but the file contains ${state.countedRecords}.`,
        recordCount,
        options
      );
    }

    if (state.totalsReliable && Predicate.isNotNull(debitTotal) && Predicate.isNotNull(creditTotal)) {
      const expectedDebit = milli(debitTotal);
      const expectedCredit = milli(creditTotal);

      if (expectedDebit !== state.debitTotalMilli) {
        fail(
          state,
          `${where(lineNumber, '9')}: trailer debit total is ${formatAmount(debitTotal)}, but detail-0000 movements sum to ${formatAmount(
            state.debitTotalMilli / 1000
          )}.`,
          debitTotal,
          options
        );
      }

      if (expectedCredit !== state.creditTotalMilli) {
        fail(
          state,
          `${where(lineNumber, '9')}: trailer credit total is ${formatAmount(creditTotal)}, but detail-0000 movements sum to ${formatAmount(
            state.creditTotalMilli / 1000
          )}.`,
          creditTotal,
          options
        );
      }
    }
  }

  return new CodaTrailer({
    lineNumber,
    recordCount: recordCount ?? 0,
    debitTotal: debitTotal ?? 0,
    creditTotal: creditTotal ?? 0,
    multipleFileCode: multipleFileCode ?? 0,
  });
};

type StatementParseResult = Result.Result<CodaDocument, ReadonlyArray<SchemaIssue.Issue>>;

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
  const state = makeState(yearBase);

  let header: CodaHeader | null = null;
  let oldBalance: CodaOldBalance | null = null;
  let newBalance: CodaNewBalance | null = null;
  let trailer: CodaTrailer | null = null;
  let sawRecord8 = false;

  const movements: Array<PendingMovement> = [];
  const movementsByKey = MutableHashMap.empty<string, PendingMovement>();
  const movementsBySequence = MutableHashMap.empty<number, PendingMovement>();
  const lastInformationByKey = MutableHashMap.empty<string, PendingInformation>();
  const freeCommunicationChunks = MutableHashMap.empty<number, Array<string>>();

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const lineNumber = startLineNumber + index;

    if (line.length !== RECORD_LENGTH) {
      fail(
        state,
        `Line ${lineNumber} (record ${at(line, 1) || 'unknown'}): expected ${RECORD_LENGTH} characters, got ${line.length}.`,
        line,
        options
      );
      if (at(line, 1) === '2' && at(line, 2) === '1') state.totalsReliable = false;
      continue;
    }

    const rawRecordType = at(line, 1);
    const parsedRecordType = Schema.decodeUnknownResult(RecordType)(rawRecordType);
    if (Result.isFailure(parsedRecordType)) {
      fail(state, `Line ${lineNumber}: unknown record type "${rawRecordType}". Expected one of ${RECORD_TYPE_LIST}.`, rawRecordType, options);
      continue;
    }

    const recordType = parsedRecordType.success;
    if (RECORD_TYPES[recordType].counted) state.countedRecords++;

    Match.value(recordType).pipe(
      Match.when('0', () => {
        if (Predicate.isNotNull(header)) {
          fail(state, `${where(lineNumber, '0')}: duplicate header record 0.`, line, options);
          return;
        }
        if (index !== 0) {
          fail(state, `${where(lineNumber, '0')}: header record 0 must be the first record of its statement.`, line, options);
        }
        header = parseHeader(state, lineNumber, line, options);
      }),

      Match.when('1', () => {
        if (Predicate.isNotNull(oldBalance)) {
          fail(state, `${where(lineNumber, '1')}: duplicate old balance record 1.`, line, options);
          return;
        }
        if (movements.length > 0 || Predicate.isNotNull(newBalance)) {
          fail(state, `${where(lineNumber, '1')}: old balance record 1 must precede all movements and the new balance.`, line, options);
        }
        oldBalance = parseOldBalance(state, lineNumber, line, options);
      }),

      Match.when('2', () => {
        const articleCode = at(line, 2);
        const movementRecordType = `2.${articleCode}`;
        if (articleCode === '1' || articleCode === '2' || articleCode === '3') {
          if (Predicate.isNull(oldBalance)) {
            fail(
              state,
              `${where(lineNumber, movementRecordType)}: movement record ${movementRecordType} must follow the old balance record 1.`,
              line,
              options
            );
          }
          if (Predicate.isNotNull(newBalance)) {
            fail(
              state,
              `${where(lineNumber, movementRecordType)}: movement record ${movementRecordType} must precede the new balance record 8.`,
              line,
              options
            );
          }
        }

        if (articleCode === '1') {
          const movement = parseMovement(state, lineNumber, line, options);
          if (Predicate.isNotNull(movement)) {
            movements.push(movement);
            MutableHashMap.set(movementsByKey, detailKey(movement.sequenceNumber, movement.detailNumber), movement);
            MutableHashMap.set(movementsBySequence, movement.sequenceNumber, movement);
          }
          return;
        }

        if (articleCode === '2' || articleCode === '3') {
          const sequenceNumber = integerField(state, lineNumber, movementRecordType, line, 3, 6, 'sequence number', options);
          const detailNumber = integerField(state, lineNumber, movementRecordType, line, 7, 10, 'detail number', options);
          if (Predicate.isNull(sequenceNumber) || Predicate.isNull(detailNumber)) return;

          const found = MutableHashMap.get(movementsByKey, detailKey(sequenceNumber, detailNumber));
          if (Option.isNone(found)) {
            fail(
              state,
              `${where(lineNumber, movementRecordType)}: no movement record 2.1 with sequence number ${sequenceNumber} and detail number ${detailNumber} precedes this record.`,
              line,
              options
            );
            return;
          }
          const movement = found.value;

          if (articleCode === '2') {
            movement.communication.chunks.push(at(line, 11, 63));
            movement.customerReference = text(line, 64, 98);
            movement.counterpartyBic = text(line, 99, 109);
            movement.rTransactionType = text(line, 113) || null;
            movement.returnReasonCode = text(line, 114, 117);
            movement.categoryPurpose = text(line, 118, 121);
            movement.purpose = text(line, 122, 125);
          } else {
            movement.counterpartyAccount = text(line, 11, 47);
            movement.counterpartyName = text(line, 48, 82);
            movement.communication.chunks.push(at(line, 83, 125));
          }
          return;
        }

        fail(state, `${where(lineNumber, '2')}: unknown article code "${articleCode}". Expected 1, 2 or 3.`, articleCode, options);
      }),

      Match.when('3', () => {
        const articleCode = at(line, 2);
        if (articleCode !== '1' && articleCode !== '2' && articleCode !== '3') {
          fail(state, `${where(lineNumber, '3')}: unknown article code "${articleCode}". Expected 1, 2 or 3.`, articleCode, options);
          return;
        }

        const sequenceNumber = integerField(state, lineNumber, `3.${articleCode}`, line, 3, 6, 'sequence number', options);
        const detailNumber = integerField(state, lineNumber, `3.${articleCode}`, line, 7, 10, 'detail number', options);
        if (Predicate.isNull(sequenceNumber) || Predicate.isNull(detailNumber)) return;

        if (articleCode === '1') {
          const information = parseInformation(state, lineNumber, line, sequenceNumber, detailNumber, options);
          if (Predicate.isNull(information)) return;

          // Record 3.1 links to its movement by sequence number only; its
          // detail number counts information records, not movement details.
          const found = Option.orElse(MutableHashMap.get(movementsByKey, detailKey(sequenceNumber, detailNumber)), () =>
            MutableHashMap.get(movementsBySequence, sequenceNumber)
          );
          if (Option.isNone(found)) {
            fail(
              state,
              `${where(lineNumber, '3.1')}: no movement record 2.1 with sequence number ${sequenceNumber} and detail number ${detailNumber} precedes this information record.`,
              line,
              options
            );
            return;
          }

          found.value.information.push(information);
          MutableHashMap.set(lastInformationByKey, detailKey(sequenceNumber, detailNumber), information);
          return;
        }

        const found = MutableHashMap.get(lastInformationByKey, detailKey(sequenceNumber, detailNumber));
        if (Option.isNone(found)) {
          fail(
            state,
            `${where(lineNumber, `3.${articleCode}`)}: no information record 3.1 with sequence number ${sequenceNumber} and detail number ${detailNumber} precedes this continuation record.`,
            line,
            options
          );
          return;
        }

        found.value.communication.chunks.push(articleCode === '2' ? at(line, 11, 115) : at(line, 11, 100));
      }),

      Match.when('4', () => {
        if (!sawRecord8) {
          fail(state, `${where(lineNumber, '4')}: free communication record 4 must follow the new balance record 8.`, line, options);
        }

        const sequenceNumber = integerField(state, lineNumber, '4', line, 3, 6, 'sequence number', options);
        if (Predicate.isNull(sequenceNumber)) return;
        if (Predicate.isNull(integerField(state, lineNumber, '4', line, 7, 10, 'detail number', options))) return;

        const chunks = MutableHashMap.get(freeCommunicationChunks, sequenceNumber);
        if (Option.isNone(chunks)) {
          MutableHashMap.set(freeCommunicationChunks, sequenceNumber, [at(line, 33, 112)]);
        } else {
          chunks.value.push(at(line, 33, 112));
        }
      }),

      Match.when('8', () => {
        sawRecord8 = true;
        if (Predicate.isNotNull(newBalance)) {
          fail(state, `${where(lineNumber, '8')}: duplicate new balance record 8.`, line, options);
          return;
        }
        if (Predicate.isNull(oldBalance)) {
          fail(state, `${where(lineNumber, '8')}: new balance record 8 must follow the old balance record 1.`, line, options);
          return;
        }
        newBalance = parseNewBalance(state, lineNumber, line, oldBalance.account.structure, options);
      }),

      Match.when(TRAILER_RECORD_TYPE, () => {
        trailer = parseTrailer(state, lineNumber, line, options, validateTrailer);
      }),

      Match.exhaustive
    );
  }

  const completedMovements = Array.map(
    movements,
    movement =>
      new CodaMovement({
        ...movement,
        communication: finishCommunication(movement.communication, state, options),
        information: Array.map(
          movement.information,
          information => new CodaInformation({ ...information, communication: finishCommunication(information.communication, state, options) })
        ),
      })
  );

  if (Predicate.isNull(header)) {
    fail(state, 'Missing required header record 0.', '', options);
  }

  if (Predicate.isNull(oldBalance)) {
    fail(state, 'Missing required old balance record 1.', '', options);
  }

  if (movements.length > 0 && !sawRecord8) {
    fail(state, 'Missing required new balance record 8 for a file containing movements.', '', options);
  }

  if (Predicate.isNull(trailer)) {
    fail(state, 'Missing required trailer record 9.', '', options);
  }

  const freeCommunications: Array<CodaFreeCommunication> = Array.map(
    Array.fromIterable(freeCommunicationChunks),
    ([sequenceNumber, chunks]) =>
      new CodaFreeCommunication({
        sequenceNumber,
        text: String.trim(
          Array.join(
            Array.map(chunks, chunk => String.trimEnd(chunk)),
            ''
          )
        ),
      })
  );

  const document = { header, oldBalance, movements: completedMovements, newBalance, freeCommunications, trailer };

  const decoded = Schema.decodeResult(CodaDocument)(document, options);
  if (Result.isFailure(decoded)) {
    fail(state, `CODA document failed schema validation: ${decoded.failure.message}`, document, options);
    return Result.fail(state.errors);
  }

  if (state.errors.length > 0) return Result.fail(state.errors);
  return Result.succeed(decoded.success);
};

interface StatementBlock {
  lines: Array<string>;
  startLine: number;
}

const splitStatements = (lines: ReadonlyArray<string>): Array<StatementBlock> => {
  const blocks: Array<StatementBlock> = [];
  let start = 0;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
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
export const decodeCodaResult = (
  input: string,
  options?: { readonly yearBase?: number; readonly validateTrailer?: boolean },
  parseOptions: SchemaAST.ParseOptions = {}
): Result.Result<ReadonlyArray<CodaDocument>, ReadonlyArray<SchemaIssue.Issue>> => {
  const yearBase = options?.yearBase ?? DEFAULT_YEAR_BASE;
  const validateTrailer = options?.validateTrailer ?? true;
  const lines = Array.fromIterable(String.split(/\r?\n/)(String.replace(/^\uFEFF/, '')(input)));
  while (Option.exists(Array.last(lines), String.isEmpty)) lines.pop();

  const results = Array.map(splitStatements(lines), block => ({
    startLine: block.startLine,
    result: parseStatement(block.lines, block.startLine, yearBase, parseOptions, validateTrailer),
  }));

  const documents = Array.flatMap(results, ({ result }) => (Result.isSuccess(result) ? [result.success] : []));
  const errors = Array.flatMap(results, ({ result }) => (Result.isFailure(result) ? [...result.failure] : []));

  if (validateTrailer) {
    for (let index = 0; index < results.length; index++) {
      const current = results[index]!.result;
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
  }

  return errors.length > 0 ? Result.fail(errors) : Result.succeed(documents);
};
