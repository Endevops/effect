import { Effect, Match, Predicate, Result, Schema } from 'effect';

import type { CodaErrorReason } from './errors.ts';
import type {
  CodaAccount,
  CodaAccountStructure,
  CodaCommunication,
  CodaDocument,
  CodaFreeCommunication,
  CodaHeader,
  CodaInformation,
  CodaMovement,
  CodaNewBalance,
  CodaOldBalance,
  CodaSign,
  CodaTrailer,
} from './schema.ts';

import {
  CodaParsingError,
  InvalidAmountError,
  InvalidDateError,
  InvalidFieldError,
  InvalidRecordLengthError,
  InvalidSignError,
  InvalidStructuredFieldError,
  MissingRecordError,
  OrphanRecordError,
  RecordCountMismatchError,
  RecordOrderError,
  SchemaValidationError,
  TotalMismatchError,
  UnknownAccountStructureError,
  UnknownArticleCodeError,
  UnknownRecordTypeError,
} from './errors.ts';
import { CodaDocument as CodaDocumentSchema } from './schema.ts';
import { decodeStructuredCommunication } from './structured.ts';

const RECORD_LENGTH = 128;
const COUNTED_RECORD_TYPES = new Set(['1', '2', '3', '8']);
const KNOWN_RECORD_TYPES = new Set(['0', '1', '2', '3', '4', '8', '9']);

/**
 * @description Result of parsing a physical CODA file: every logical statement plus every problem found.
 */
export interface CodaParseResult {
  readonly documents: ReadonlyArray<CodaDocument>;
  readonly errors: ReadonlyArray<CodaParsingError>;
}

export interface CodaParseOptions {
  /**
   * @description Base year added to the two-digit year in DDMMYY fields. The CODA standard does not define the century, so this is an application
   * choice. Defaults to 2000.
   */
  readonly yearBase?: number;
}

interface ParseState {
  readonly errors: Array<CodaParsingError>;
  readonly yearBase: number;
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

const at = (line: string, start: number, end: number = start): string => line.slice(start - 1, end);
const text = (line: string, start: number, end: number = start): string => at(line, start, end).trim();
const where = (lineNumber: number, recordType: string): string => `Line ${lineNumber} (record ${recordType})`;
const milli = (value: number): number => Math.round(value * 1000);
const formatAmount = (value: number): string => value.toFixed(3);

const fail = (state: ParseState, reason: CodaErrorReason): void => {
  state.errors.push(new CodaParsingError({ message: reason.message, reason }));
};

const integerField = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  line: string,
  start: number,
  end: number,
  field: string
): number | null => {
  const value = at(line, start, end);
  if (!/^\d+$/.test(value)) {
    fail(
      state,
      new InvalidFieldError({
        message: `${where(lineNumber, recordType)}: field "${field}" must contain digits only, got "${value}".`,
        lineNumber,
        recordType,
        field,
        value,
      })
    );
    return null;
  }
  return Number(value);
};

const amountField = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  line: string,
  start: number,
  end: number,
  field: string
): number | null => {
  const value = at(line, start, end);
  if (!/^\d{15}$/.test(value)) {
    fail(
      state,
      new InvalidAmountError({
        message: `${where(lineNumber, recordType)}: field "${field}" must be 15 digits (12 digits and 3 decimals), got "${value}".`,
        lineNumber,
        recordType,
        field,
        value,
      })
    );
    return null;
  }
  return Number(value) / 1000;
};

const signField = (state: ParseState, lineNumber: number, recordType: string, line: string, position: number, field: string): CodaSign | null => {
  const value = at(line, position);
  if (value === '0') return 'credit';
  if (value === '1') return 'debit';
  fail(
    state,
    new InvalidSignError({
      message: `${where(lineNumber, recordType)}: field "${field}" must be "0" (credit) or "1" (debit), got "${value}".`,
      lineNumber,
      recordType,
      field,
      value,
    })
  );
  return null;
};

const dateField = (
  state: ParseState,
  lineNumber: number,
  recordType: string,
  line: string,
  start: number,
  end: number,
  field: string,
  allowZero = false
): string | null => {
  const value = at(line, start, end);
  if (allowZero && value === '000000') return null;

  if (!/^\d{6}$/.test(value)) {
    fail(
      state,
      new InvalidDateError({
        message: `${where(lineNumber, recordType)}: field "${field}" must be a DDMMYY date, got "${value}".`,
        lineNumber,
        recordType,
        field,
        value,
      })
    );
    return null;
  }

  const day = Number(value.slice(0, 2));
  const month = Number(value.slice(2, 4));
  const year = state.yearBase + Number(value.slice(4, 6));
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    fail(
      state,
      new InvalidDateError({
        message: `${where(lineNumber, recordType)}: field "${field}" is not a valid DDMMYY date, got "${value}".`,
        lineNumber,
        recordType,
        field,
        value,
      })
    );
    return null;
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const accountStructureField = (state: ParseState, lineNumber: number, line: string): CodaAccountStructure => {
  const value = at(line, 2);
  if (value === '0') return 0;
  if (value === '1') return 1;
  if (value === '2') return 2;
  if (value === '3') return 3;

  fail(
    state,
    new UnknownAccountStructureError({
      message: `${where(lineNumber, '1')}: field "account structure" must be 0, 1, 2 or 3, got "${value}".`,
      lineNumber,
      value,
    })
  );
  return 0;
};

const accountField = (state: ParseState, lineNumber: number, recordType: string, structure: CodaAccountStructure, raw: string): CodaAccount => {
  let number: string;
  let currency: string | null;

  if (structure === 0) {
    number = raw.slice(0, 12).trim();
    currency = raw.slice(13, 16).trim() || null;
    if (!/^\d{12}$/.test(number)) {
      fail(
        state,
        new InvalidFieldError({
          message: `${where(lineNumber, recordType)}: field "account number" must be a 12-digit Belgian account number, got "${number}".`,
          lineNumber,
          recordType,
          field: 'account number',
          value: number,
        })
      );
    }
  } else if (structure === 2) {
    number = raw.slice(0, 31).trim();
    currency = raw.slice(34, 37).trim() || null;
  } else {
    number = raw.slice(0, 34).trim();
    currency = raw.slice(34, 37).trim() || null;
  }

  if (number === '') {
    fail(
      state,
      new InvalidFieldError({
        message: `${where(lineNumber, recordType)}: field "account number" is empty.`,
        lineNumber,
        recordType,
        field: 'account number',
        value: number,
      })
    );
  }

  if (Predicate.isNotNull(currency) && !/^[A-Z]{3}$/.test(currency)) {
    fail(
      state,
      new InvalidFieldError({
        message: `${where(lineNumber, recordType)}: field "currency" must be a 3-letter ISO code, got "${currency}".`,
        lineNumber,
        recordType,
        field: 'currency',
        value: currency,
      })
    );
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
  end: number
): PendingCommunication | null => {
  const type = at(line, typePosition);
  const zone = at(line, start, end);

  if (type === '0') {
    return { lineNumber, recordType, type: 'unstructured', format: null, chunks: [zone] };
  }

  if (type === '1') {
    const format = zone.slice(0, 3).trim();
    if (!/^\d{3}$/.test(format)) {
      fail(
        state,
        new InvalidFieldError({
          message: `${where(lineNumber, recordType)}: field "communication format" must be a 3-digit code, got "${format}".`,
          lineNumber,
          recordType,
          field: 'communication format',
          value: format,
        })
      );
    }
    return { lineNumber, recordType, type: 'structured', format, chunks: [zone.slice(3)] };
  }

  fail(
    state,
    new InvalidFieldError({
      message: `${where(lineNumber, recordType)}: field "communication type" must be "0" (unstructured) or "1" (structured), got "${type}".`,
      lineNumber,
      recordType,
      field: 'communication type',
      value: type,
    })
  );
  return null;
};

const finishCommunication = (communication: PendingCommunication, state: ParseState): CodaCommunication => {
  // Structured payloads are position-based, so their fixed-width chunks must
  // be joined without trimming at record boundaries.
  const value =
    communication.type === 'structured'
      ? communication.chunks.join('').trimEnd()
      : communication.chunks
          .map(chunk => chunk.trimEnd())
          .join('')
          .trim();

  let parsed: CodaCommunication['parsed'] = null;

  if (communication.type === 'structured' && Predicate.isNotNull(communication.format)) {
    const result = decodeStructuredCommunication(communication.format, value, { yearBase: state.yearBase });
    parsed = result.value;

    for (const issue of result.issues) {
      fail(
        state,
        new InvalidStructuredFieldError({
          message: `${where(communication.lineNumber, communication.recordType)}: structured communication "${
            communication.format
          }", field "${issue.field}" ${issue.expected}, got "${issue.value}".`,
          lineNumber: communication.lineNumber,
          recordType: communication.recordType,
          format: communication.format,
          field: issue.field,
          value: issue.value,
          expected: issue.expected,
        })
      );
    }
  }

  return { type: communication.type, format: communication.format, text: value, parsed };
};

const parseHeader = (state: ParseState, lineNumber: number, line: string): CodaHeader => ({
  lineNumber,
  creationDate: dateField(state, lineNumber, '0', line, 6, 11, 'creation date') ?? '',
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
  version: integerField(state, lineNumber, '0', line, 128, 128, 'version code') ?? 0,
});

const parseOldBalance = (state: ParseState, lineNumber: number, line: string): CodaOldBalance => {
  const structure = accountStructureField(state, lineNumber, line);

  return {
    lineNumber,
    statementNumber: text(line, 126, 128),
    account: accountField(state, lineNumber, '1', structure, at(line, 6, 42)),
    balance: {
      sign: signField(state, lineNumber, '1', line, 43, 'old balance sign') ?? 'credit',
      amount: amountField(state, lineNumber, '1', line, 44, 58, 'old balance') ?? 0,
    },
    date: dateField(state, lineNumber, '1', line, 59, 64, 'old balance date') ?? '',
    accountHolderName: text(line, 65, 90),
    accountDescription: text(line, 91, 125),
  };
};

const parseNewBalance = (state: ParseState, lineNumber: number, line: string, structure: CodaAccountStructure): CodaNewBalance => ({
  lineNumber,
  statementNumber: text(line, 2, 4),
  account: accountField(state, lineNumber, '8', structure, at(line, 5, 41)),
  balance: {
    sign: signField(state, lineNumber, '8', line, 42, 'new balance sign') ?? 'credit',
    amount: amountField(state, lineNumber, '8', line, 43, 57, 'new balance') ?? 0,
  },
  date: dateField(state, lineNumber, '8', line, 58, 63, 'new balance date') ?? '',
});

const parseMovement = (state: ParseState, lineNumber: number, line: string): PendingMovement | null => {
  const sequenceNumber = integerField(state, lineNumber, '2.1', line, 3, 6, 'sequence number');
  const detailNumber = integerField(state, lineNumber, '2.1', line, 7, 10, 'detail number');
  if (Predicate.isNull(sequenceNumber) || Predicate.isNull(detailNumber)) return null;

  const sign = signField(state, lineNumber, '2.1', line, 32, 'movement sign');
  const amount = amountField(state, lineNumber, '2.1', line, 33, 47, 'amount');
  if (Predicate.isNull(sign) || Predicate.isNull(amount)) {
    state.totalsReliable = false;
    return null;
  }

  const communication = startCommunication(state, lineNumber, '2.1', line, 62, 63, 115);
  if (Predicate.isNull(communication)) {
    state.totalsReliable = false;
    return null;
  }

  const globalisationRaw = at(line, 125);
  if (!/^\d$/.test(globalisationRaw)) {
    fail(
      state,
      new InvalidFieldError({
        message: `${where(lineNumber, '2.1')}: field "globalisation code" must be a digit, got "${globalisationRaw}".`,
        lineNumber,
        recordType: '2.1',
        field: 'globalisation code',
        value: globalisationRaw,
      })
    );
  }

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
    valueDate: dateField(state, lineNumber, '2.1', line, 48, 53, 'value date', true),
    transactionCode: at(line, 54, 61).trim(),
    communication,
    entryDate: dateField(state, lineNumber, '2.1', line, 116, 121, 'entry date') ?? '',
    statementNumber: text(line, 122, 124),
    globalisationCode: /^\d$/.test(globalisationRaw) && globalisationRaw !== '0' ? Number(globalisationRaw) : null,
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
  detailNumber: number
): PendingInformation | null => {
  const communication = startCommunication(state, lineNumber, '3.1', line, 40, 41, 113);
  if (Predicate.isNull(communication)) return null;

  return { lineNumber, sequenceNumber, detailNumber, bankReference: text(line, 11, 31), transactionCode: at(line, 32, 39).trim(), communication };
};

const parseTrailer = (state: ParseState, lineNumber: number, line: string): CodaTrailer => {
  const recordCount = integerField(state, lineNumber, '9', line, 17, 22, 'record count');
  const debitTotal = amountField(state, lineNumber, '9', line, 23, 37, 'debit total');
  const creditTotal = amountField(state, lineNumber, '9', line, 38, 52, 'credit total');
  const multipleFileCode = integerField(state, lineNumber, '9', line, 128, 128, 'multiple file code');

  if (Predicate.isNotNull(multipleFileCode) && multipleFileCode !== 1 && multipleFileCode !== 2) {
    fail(
      state,
      new InvalidFieldError({
        message: `${where(lineNumber, '9')}: field "multiple file code" must be 1 or 2, got "${at(line, 128)}".`,
        lineNumber,
        recordType: '9',
        field: 'multiple file code',
        value: at(line, 128),
      })
    );
  }

  if (Predicate.isNotNull(recordCount) && recordCount !== state.countedRecords) {
    fail(
      state,
      new RecordCountMismatchError({
        message: `${where(lineNumber, '9')}: trailer reports ${recordCount} countable record(s), but the file contains ${state.countedRecords}.`,
        expected: recordCount,
        actual: state.countedRecords,
      })
    );
  }

  if (state.totalsReliable && Predicate.isNotNull(debitTotal) && Predicate.isNotNull(creditTotal)) {
    const expectedDebit = milli(debitTotal);
    const expectedCredit = milli(creditTotal);

    if (expectedDebit !== state.debitTotalMilli) {
      fail(
        state,
        new TotalMismatchError({
          message: `${where(lineNumber, '9')}: trailer debit total is ${formatAmount(
            debitTotal
          )}, but detail-0000 movements sum to ${formatAmount(state.debitTotalMilli / 1000)}.`,
          kind: 'debit',
          expected: debitTotal,
          actual: state.debitTotalMilli / 1000,
        })
      );
    }

    if (expectedCredit !== state.creditTotalMilli) {
      fail(
        state,
        new TotalMismatchError({
          message: `${where(lineNumber, '9')}: trailer credit total is ${formatAmount(
            creditTotal
          )}, but detail-0000 movements sum to ${formatAmount(state.creditTotalMilli / 1000)}.`,
          kind: 'credit',
          expected: creditTotal,
          actual: state.creditTotalMilli / 1000,
        })
      );
    }
  }

  return {
    lineNumber,
    recordCount: recordCount ?? 0,
    debitTotal: debitTotal ?? 0,
    creditTotal: creditTotal ?? 0,
    multipleFileCode: multipleFileCode ?? 0,
  };
};

const toInformation = (information: PendingInformation, state: ParseState): CodaInformation => ({
  lineNumber: information.lineNumber,
  sequenceNumber: information.sequenceNumber,
  detailNumber: information.detailNumber,
  bankReference: information.bankReference,
  transactionCode: information.transactionCode,
  communication: finishCommunication(information.communication, state),
});

const toMovement = (movement: PendingMovement, state: ParseState): CodaMovement => ({
  lineNumber: movement.lineNumber,
  sequenceNumber: movement.sequenceNumber,
  detailNumber: movement.detailNumber,
  bankReference: movement.bankReference,
  sign: movement.sign,
  amount: movement.amount,
  valueDate: movement.valueDate,
  transactionCode: movement.transactionCode,
  communication: finishCommunication(movement.communication, state),
  entryDate: movement.entryDate,
  statementNumber: movement.statementNumber,
  globalisationCode: movement.globalisationCode,
  customerReference: movement.customerReference,
  counterpartyBic: movement.counterpartyBic,
  rTransactionType: movement.rTransactionType,
  returnReasonCode: movement.returnReasonCode,
  categoryPurpose: movement.categoryPurpose,
  purpose: movement.purpose,
  counterpartyAccount: movement.counterpartyAccount,
  counterpartyName: movement.counterpartyName,
  information: movement.information.map(information => toInformation(information, state)),
});

interface StatementParseResult {
  document: CodaDocument;
  errors: Array<CodaParsingError>;
  trailer: CodaTrailer | null;
}

/**
 * @description Parses one logical statement (records 0 through 9) while collecting every problem it finds. Invalid records are left out and `errors`
 * explains why.
 */
const parseStatement = (lines: ReadonlyArray<string>, startLineNumber: number, yearBase: number): StatementParseResult => {
  const state: ParseState = { errors: [], yearBase, countedRecords: 0, debitTotalMilli: 0, creditTotalMilli: 0, totalsReliable: true };

  let header: CodaHeader | null = null;
  let oldBalance: CodaOldBalance | null = null;
  let newBalance: CodaNewBalance | null = null;
  let trailer: CodaTrailer | null = null;

  const movements: Array<PendingMovement> = [];
  const movementsByKey = new Map<string, PendingMovement>();
  const movementsBySequence = new Map<number, PendingMovement>();
  const lastInformationBySequence = new Map<number, PendingInformation>();
  const freeCommunicationChunks = new Map<number, Array<string>>();

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const lineNumber = startLineNumber + index;

    if (line.length !== RECORD_LENGTH) {
      fail(
        state,
        new InvalidRecordLengthError({
          message: `Line ${lineNumber} (record ${at(line, 1) || 'unknown'}): expected ${RECORD_LENGTH} characters, got ${line.length}.`,
          lineNumber,
          length: line.length,
        })
      );
      continue;
    }

    const recordType = at(line, 1);
    if (!KNOWN_RECORD_TYPES.has(recordType)) {
      fail(
        state,
        new UnknownRecordTypeError({
          message: `Line ${lineNumber}: unknown record type "${recordType}". Expected one of 0, 1, 2, 3, 4, 8 or 9.`,
          lineNumber,
          recordType,
        })
      );
      continue;
    }

    if (COUNTED_RECORD_TYPES.has(recordType)) state.countedRecords++;

    Match.value(recordType).pipe(
      Match.when('0', () => {
        if (Predicate.isNotNull(header)) {
          fail(state, new RecordOrderError({ message: `${where(lineNumber, '0')}: duplicate header record 0.`, lineNumber, recordType: '0' }));
          return;
        }
        if (index !== 0) {
          fail(
            state,
            new RecordOrderError({
              message: `${where(lineNumber, '0')}: header record 0 must be the first record of its statement.`,
              lineNumber,
              recordType: '0',
            })
          );
        }
        header = parseHeader(state, lineNumber, line);
      }),

      Match.when('1', () => {
        if (Predicate.isNotNull(oldBalance)) {
          fail(state, new RecordOrderError({ message: `${where(lineNumber, '1')}: duplicate old balance record 1.`, lineNumber, recordType: '1' }));
          return;
        }
        if (movements.length > 0 || Predicate.isNotNull(newBalance)) {
          fail(
            state,
            new RecordOrderError({
              message: `${where(lineNumber, '1')}: old balance record 1 must precede all movements and the new balance.`,
              lineNumber,
              recordType: '1',
            })
          );
        }
        oldBalance = parseOldBalance(state, lineNumber, line);
      }),

      Match.when('2', () => {
        const articleCode = at(line, 2);
        if (articleCode === '1' || articleCode === '2' || articleCode === '3') {
          const recordType = `2.${articleCode}`;
          if (Predicate.isNull(oldBalance)) {
            fail(
              state,
              new RecordOrderError({
                message: `${where(lineNumber, recordType)}: movement record ${recordType} must follow the old balance record 1.`,
                lineNumber,
                recordType,
              })
            );
          }
          if (Predicate.isNotNull(newBalance)) {
            fail(
              state,
              new RecordOrderError({
                message: `${where(lineNumber, recordType)}: movement record ${recordType} must precede the new balance record 8.`,
                lineNumber,
                recordType,
              })
            );
          }
        }

        if (articleCode === '1') {
          const movement = parseMovement(state, lineNumber, line);
          if (Predicate.isNotNull(movement)) {
            movements.push(movement);
            movementsByKey.set(`${movement.sequenceNumber}:${movement.detailNumber}`, movement);
            movementsBySequence.set(movement.sequenceNumber, movement);
          }
          return;
        }

        if (articleCode === '2' || articleCode === '3') {
          const sequenceNumber = integerField(state, lineNumber, `2.${articleCode}`, line, 3, 6, 'sequence number');
          const detailNumber = integerField(state, lineNumber, `2.${articleCode}`, line, 7, 10, 'detail number');
          if (Predicate.isNull(sequenceNumber) || Predicate.isNull(detailNumber)) return;

          const movement = movementsByKey.get(`${sequenceNumber}:${detailNumber}`);
          if (Predicate.isUndefined(movement)) {
            fail(
              state,
              new OrphanRecordError({
                message: `${where(lineNumber, `2.${articleCode}`)}: no movement record 2.1 with sequence number ${sequenceNumber} and detail number ${detailNumber} precedes this record.`,
                lineNumber,
                recordType: `2.${articleCode}`,
                sequenceNumber,
                detailNumber,
              })
            );
            return;
          }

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

        fail(
          state,
          new UnknownArticleCodeError({
            message: `${where(lineNumber, '2')}: unknown article code "${articleCode}". Expected 1, 2 or 3.`,
            lineNumber,
            recordType: '2',
            articleCode,
          })
        );
      }),

      Match.when('3', () => {
        const articleCode = at(line, 2);
        if (articleCode !== '1' && articleCode !== '2' && articleCode !== '3') {
          fail(
            state,
            new UnknownArticleCodeError({
              message: `${where(lineNumber, '3')}: unknown article code "${articleCode}". Expected 1, 2 or 3.`,
              lineNumber,
              recordType: '3',
              articleCode,
            })
          );
          return;
        }

        const sequenceNumber = integerField(state, lineNumber, `3.${articleCode}`, line, 3, 6, 'sequence number');
        const detailNumber = integerField(state, lineNumber, `3.${articleCode}`, line, 7, 10, 'detail number');
        if (Predicate.isNull(sequenceNumber) || Predicate.isNull(detailNumber)) return;

        if (articleCode === '1') {
          const information = parseInformation(state, lineNumber, line, sequenceNumber, detailNumber);
          if (Predicate.isNull(information)) return;

          // Record 3.1 links to its movement by sequence number only; its
          // detail number counts information records, not movement details.
          const movement = movementsByKey.get(`${sequenceNumber}:${detailNumber}`) ?? movementsBySequence.get(sequenceNumber);
          if (Predicate.isUndefined(movement)) {
            fail(
              state,
              new OrphanRecordError({
                message: `${where(lineNumber, '3.1')}: no movement record 2.1 with sequence number ${sequenceNumber} and detail number ${detailNumber} precedes this information record.`,
                lineNumber,
                recordType: '3.1',
                sequenceNumber,
                detailNumber,
              })
            );
            return;
          }

          movement.information.push(information);
          lastInformationBySequence.set(sequenceNumber, information);
          return;
        }

        const information = lastInformationBySequence.get(sequenceNumber);
        if (Predicate.isUndefined(information)) {
          fail(
            state,
            new OrphanRecordError({
              message: `${where(lineNumber, `3.${articleCode}`)}: no information record 3.1 with sequence number ${sequenceNumber} precedes this continuation record.`,
              lineNumber,
              recordType: `3.${articleCode}`,
              sequenceNumber,
              detailNumber,
            })
          );
          return;
        }

        information.communication.chunks.push(articleCode === '2' ? at(line, 11, 115) : at(line, 11, 100));
      }),

      Match.when('4', () => {
        if (Predicate.isNull(newBalance)) {
          fail(
            state,
            new RecordOrderError({
              message: `${where(lineNumber, '4')}: free communication record 4 must follow the new balance record 8.`,
              lineNumber,
              recordType: '4',
            })
          );
        }

        const sequenceNumber = integerField(state, lineNumber, '4', line, 3, 6, 'sequence number');
        if (Predicate.isNull(sequenceNumber)) return;
        if (Predicate.isNull(integerField(state, lineNumber, '4', line, 7, 10, 'detail number'))) return;

        const chunks = freeCommunicationChunks.get(sequenceNumber);
        if (Predicate.isUndefined(chunks)) {
          freeCommunicationChunks.set(sequenceNumber, [at(line, 33, 112)]);
        } else {
          chunks.push(at(line, 33, 112));
        }
      }),

      Match.when('8', () => {
        if (Predicate.isNotNull(newBalance)) {
          fail(state, new RecordOrderError({ message: `${where(lineNumber, '8')}: duplicate new balance record 8.`, lineNumber, recordType: '8' }));
          return;
        }
        if (Predicate.isNull(oldBalance)) {
          fail(
            state,
            new RecordOrderError({
              message: `${where(lineNumber, '8')}: new balance record 8 must follow the old balance record 1.`,
              lineNumber,
              recordType: '8',
            })
          );
        }
        newBalance = parseNewBalance(state, lineNumber, line, oldBalance?.account.structure ?? 0);
      }),

      Match.when('9', () => {
        trailer = parseTrailer(state, lineNumber, line);
      }),

      Match.orElseAbsurd
    );
  }

  const completedMovements = movements.map(movement => toMovement(movement, state));

  if (Predicate.isNull(header)) {
    fail(state, new MissingRecordError({ message: 'Missing required header record 0.', recordType: '0' }));
  }

  if (Predicate.isNull(oldBalance)) {
    fail(state, new MissingRecordError({ message: 'Missing required old balance record 1.', recordType: '1' }));
  }

  if (movements.length > 0 && Predicate.isNull(newBalance)) {
    fail(state, new MissingRecordError({ message: 'Missing required new balance record 8 for a file containing movements.', recordType: '8' }));
  }

  if (Predicate.isNull(trailer)) {
    fail(state, new MissingRecordError({ message: 'Missing required trailer record 9.', recordType: '9' }));
  }

  const freeCommunications: Array<CodaFreeCommunication> = [...freeCommunicationChunks.entries()].map(([sequenceNumber, chunks]) => ({
    sequenceNumber,
    text: chunks
      .map(chunk => chunk.trimEnd())
      .join('')
      .trim(),
  }));

  const document: CodaDocument = { header, oldBalance, movements: completedMovements, newBalance, freeCommunications, trailer };

  const decoded = Schema.decodeResult(CodaDocumentSchema)(document);
  if (Result.isFailure(decoded)) {
    fail(state, new SchemaValidationError({ message: `CODA document failed schema validation: ${decoded.failure.message}` }));
    return { document, errors: state.errors, trailer };
  }

  return { document: decoded.success, errors: state.errors, trailer };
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
    if (line.length === RECORD_LENGTH && at(line, 1) === '9') {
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
 * @description Parses a physical CODA file. A physical file may contain several logical statements; each is returned in file order. Every problem is
 * collected, so the returned documents are best effort.
 */
export const parseCodaResult = (input: string, options?: CodaParseOptions): CodaParseResult => {
  const yearBase = options?.yearBase ?? 2000;
  const lines = input.replace(/^\uFEFF/, '').split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();

  const results = splitStatements(lines).map(block => ({
    startLine: block.startLine,
    result: parseStatement(block.lines, block.startLine, yearBase),
  }));

  const documents = results.map(({ result }) => result.document);
  const errors = results.flatMap(({ result }) => result.errors);

  for (let index = 0; index < results.length; index++) {
    const current = results[index]!;
    const next = results[index + 1];
    const multipleFileCode = current.result.trailer?.multipleFileCode;

    if (multipleFileCode === 1 && Predicate.isUndefined(next)) {
      const lineNumber = current.result.trailer!.lineNumber;
      errors.push(
        new CodaParsingError({
          message: `Line ${lineNumber} (record 9): trailer says another file follows, but no further statement was found.`,
          reason: new MissingRecordError({
            message: 'Trailer record 9 has multiple file code 1, but no following statement was found.',
            recordType: '0',
          }),
        })
      );
    }

    if (multipleFileCode === 2 && Predicate.isNotUndefined(next)) {
      errors.push(
        new CodaParsingError({
          message: `Line ${next.startLine} (record 0): a new statement starts after a trailer with multiple file code 2 (last file).`,
          reason: new RecordOrderError({
            message: 'A new statement starts after a trailer with multiple file code 2 (last file).',
            lineNumber: next.startLine,
            recordType: '0',
          }),
        })
      );
    }
  }

  return { documents, errors };
};

/**
 * @description Effect wrapper around {@link parseCodaResult}. It fails with a {@link CodaParsingError} when at least one problem was found; the
 * wrapped `reason` is the first problem. Use `parseCodaResult` when every reason is needed.
 */
export const parseCoda = (input: string, options?: CodaParseOptions): Effect.Effect<ReadonlyArray<CodaDocument>, CodaParsingError> =>
  Effect.suspend(() => {
    const { documents, errors } = parseCodaResult(input, options);
    if (errors.length === 0) return Effect.succeed(documents);

    const first = errors[0]!;
    return Effect.fail(
      new CodaParsingError({
        message: `CODA parsing failed with ${errors.length} ${errors.length === 1 ? 'error' : 'errors'}: ${first.message}`,
        reason: first.reason,
      })
    );
  });
