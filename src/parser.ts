import { Effect, Match, Predicate, Result, Schema } from 'effect';

import type { CodaErrorReason } from './errors.ts';
import type { CodaAccountStructure } from './schema.ts';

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
import { DEFAULT_YEAR_BASE, at, parseCodaDate, text } from './fields.ts';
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
  CodaSign,
  CodaTrailer,
} from './schema.ts';
import { decodeStructuredCommunication, StructuredDecodeOptions } from './structured.ts';

const RECORD_LENGTH = 128;
const TRAILER_RECORD_TYPE = '9';

// Record types that exist, and whether they count toward trailer record 9 record count.
const RECORD_TYPES = {
  '0': { counted: false },
  '1': { counted: true },
  '2': { counted: true },
  '3': { counted: true },
  '4': { counted: false },
  '8': { counted: true },
  '9': { counted: false },
} as const;

type RecordType = keyof typeof RECORD_TYPES;

const recordTypeOf = (value: string): RecordType | null => (Object.hasOwn(RECORD_TYPES, value) ? (value as RecordType) : null);

const RECORD_TYPE_LIST = Object.keys(RECORD_TYPES).join(', ');

/**
 * @description Result of parsing a physical CODA file: every logical statement on success, every problem found on failure.
 */
export type CodaParseResult = Result.Result<ReadonlyArray<CodaDocument>, ReadonlyArray<CodaParsingError>>;

export class CodaParseOptions extends Schema.Class<CodaParseOptions>('CodaParseOptions')({
  /**
   * @description Base year added to the two-digit year in DDMMYY fields. The CODA standard does not define the century, so this is an application
   * choice. Defaults to {@link DEFAULT_YEAR_BASE}.
   */
  yearBase: Schema.optionalKey(Schema.Int),
}) {}

class ParseState extends Schema.Class<ParseState>('ParseState')({
  errors: Schema.mutable(Schema.Array(CodaParsingError)),
  yearBase: Schema.Int,
  countedRecords: Schema.mutableKey(Schema.Int),
  debitTotalMilli: Schema.mutableKey(Schema.Finite),
  creditTotalMilli: Schema.mutableKey(Schema.Finite),
  totalsReliable: Schema.mutableKey(Schema.Boolean),
}) {}

class PendingCommunication extends Schema.Class<PendingCommunication>('PendingCommunication')({
  lineNumber: Schema.Int,
  recordType: Schema.String,
  type: Schema.Literals(['unstructured', 'structured']),
  format: Schema.NullOr(Schema.String),
  chunks: Schema.mutable(Schema.Array(Schema.String)),
}) {}

class PendingInformation extends Schema.Class<PendingInformation>('PendingInformation')({
  lineNumber: Schema.Int,
  sequenceNumber: Schema.Int,
  detailNumber: Schema.Int,
  bankReference: Schema.String,
  transactionCode: Schema.String,
  communication: PendingCommunication,
}) {}

class PendingMovement extends Schema.Class<PendingMovement>('PendingMovement')({
  lineNumber: Schema.Int,
  sequenceNumber: Schema.Int,
  detailNumber: Schema.Int,
  bankReference: Schema.String,
  sign: CodaSign,
  amount: Schema.Finite,
  valueDate: Schema.NullOr(Schema.String),
  transactionCode: Schema.String,
  communication: PendingCommunication,
  entryDate: Schema.String,
  statementNumber: Schema.String,
  globalisationCode: Schema.NullOr(Schema.Int),
  customerReference: Schema.mutableKey(Schema.String),
  counterpartyBic: Schema.mutableKey(Schema.String),
  rTransactionType: Schema.mutableKey(Schema.NullOr(Schema.String)),
  returnReasonCode: Schema.mutableKey(Schema.String),
  categoryPurpose: Schema.mutableKey(Schema.String),
  purpose: Schema.mutableKey(Schema.String),
  counterpartyAccount: Schema.mutableKey(Schema.String),
  counterpartyName: Schema.mutableKey(Schema.String),
  information: Schema.mutable(Schema.Array(PendingInformation)),
}) {}

const where = (lineNumber: number, recordType: string): string => `Line ${lineNumber} (record ${recordType})`;
const detailKey = (sequenceNumber: number, detailNumber: number): string => `${sequenceNumber}:${detailNumber}`;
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

  const parsed = parseCodaDate(value, state.yearBase);

  if (Result.isFailure(parsed)) {
    fail(
      state,
      new InvalidDateError({
        message: `${where(lineNumber, recordType)}: field "${field}" ${
          parsed.failure === 'format' ? 'must be a DDMMYY date' : 'is not a valid DDMMYY date'
        }, got "${value}".`,
        lineNumber,
        recordType,
        field,
        value,
      })
    );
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

const accountStructureField = (state: ParseState, lineNumber: number, line: string): CodaAccountStructure => {
  const value = at(line, 2);
  if (Object.hasOwn(ACCOUNT_LAYOUTS, value)) return Number(value) as CodaAccountStructure;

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
  const layout = ACCOUNT_LAYOUTS[structure];
  const number = raw.slice(...layout.number).trim();
  const currency = raw.slice(...layout.currency).trim() || null;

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
  } else if (layout.belgianNumber === true && !/^\d{12}$/.test(number)) {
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

  return new CodaAccount({ structure, number, currency });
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
    return new PendingCommunication({ lineNumber, recordType, type: 'unstructured', format: null, chunks: [zone] });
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
    return new PendingCommunication({ lineNumber, recordType, type: 'structured', format, chunks: [zone.slice(3)] });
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
    const result = decodeStructuredCommunication(communication.format, value, new StructuredDecodeOptions({ yearBase: state.yearBase }));

    if (Result.isFailure(result)) {
      for (const issue of result.failure) {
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
    } else {
      parsed = result.success;
    }
  }

  return new CodaCommunication({ type: communication.type, format: communication.format, text: value, parsed });
};

const parseHeader = (state: ParseState, lineNumber: number, line: string): CodaHeader =>
  new CodaHeader({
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

  return new CodaOldBalance({
    lineNumber,
    statementNumber: text(line, 126, 128),
    account: accountField(state, lineNumber, '1', structure, at(line, 6, 42)),
    balance: new CodaAmount({
      sign: signField(state, lineNumber, '1', line, 43, 'old balance sign') ?? 'credit',
      amount: amountField(state, lineNumber, '1', line, 44, 58, 'old balance') ?? 0,
    }),
    date: dateField(state, lineNumber, '1', line, 59, 64, 'old balance date') ?? '',
    accountHolderName: text(line, 65, 90),
    accountDescription: text(line, 91, 125),
  });
};

const parseNewBalance = (state: ParseState, lineNumber: number, line: string, structure: CodaAccountStructure): CodaNewBalance =>
  new CodaNewBalance({
    lineNumber,
    statementNumber: text(line, 2, 4),
    account: accountField(state, lineNumber, '8', structure, at(line, 5, 41)),
    balance: new CodaAmount({
      sign: signField(state, lineNumber, '8', line, 42, 'new balance sign') ?? 'credit',
      amount: amountField(state, lineNumber, '8', line, 43, 57, 'new balance') ?? 0,
    }),
    date: dateField(state, lineNumber, '8', line, 58, 63, 'new balance date') ?? '',
  });

const parseMovement = (state: ParseState, lineNumber: number, line: string): PendingMovement | null => {
  const sequenceNumber = integerField(state, lineNumber, '2.1', line, 3, 6, 'sequence number');
  const detailNumber = integerField(state, lineNumber, '2.1', line, 7, 10, 'detail number');
  if (Predicate.isNull(sequenceNumber) || Predicate.isNull(detailNumber)) {
    state.totalsReliable = false;
    return null;
  }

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
  const globalisationValid = /^\d$/.test(globalisationRaw);
  if (!globalisationValid) {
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

  return new PendingMovement({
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
    globalisationCode: globalisationValid && globalisationRaw !== '0' ? Number(globalisationRaw) : null,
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
  detailNumber: number
): PendingInformation | null => {
  const communication = startCommunication(state, lineNumber, '3.1', line, 40, 41, 113);
  if (Predicate.isNull(communication)) return null;

  return new PendingInformation({
    lineNumber,
    sequenceNumber,
    detailNumber,
    bankReference: text(line, 11, 31),
    transactionCode: at(line, 32, 39).trim(),
    communication,
  });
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

  return new CodaTrailer({
    lineNumber,
    recordCount: recordCount ?? 0,
    debitTotal: debitTotal ?? 0,
    creditTotal: creditTotal ?? 0,
    multipleFileCode: multipleFileCode ?? 0,
  });
};

const toInformation = (information: PendingInformation, state: ParseState): CodaInformation =>
  new CodaInformation({ ...information, communication: finishCommunication(information.communication, state) });

const toMovement = (movement: PendingMovement, state: ParseState): CodaMovement =>
  new CodaMovement({
    ...movement,
    communication: finishCommunication(movement.communication, state),
    information: movement.information.map(information => toInformation(information, state)),
  });

type StatementParseResult = Result.Result<CodaDocument, ReadonlyArray<CodaParsingError>>;

/**
 * @description Parses one logical statement (records 0 through 9) while collecting every problem it finds. On failure `errors` explains why.
 */
const parseStatement = (lines: ReadonlyArray<string>, startLineNumber: number, yearBase: number): StatementParseResult => {
  const state = new ParseState({ errors: [], yearBase, countedRecords: 0, debitTotalMilli: 0, creditTotalMilli: 0, totalsReliable: true });

  let header: CodaHeader | null = null;
  let oldBalance: CodaOldBalance | null = null;
  let newBalance: CodaNewBalance | null = null;
  let trailer: CodaTrailer | null = null;
  let sawRecord8 = false;

  const movements: Array<PendingMovement> = [];
  const movementsByKey = new Map<string, PendingMovement>();
  const movementsBySequence = new Map<number, PendingMovement>();
  const lastInformationByKey = new Map<string, PendingInformation>();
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
      if (at(line, 1) === '2' && at(line, 2) === '1') state.totalsReliable = false;
      continue;
    }

    const rawRecordType = at(line, 1);
    const recordType = recordTypeOf(rawRecordType);
    if (recordType === null) {
      fail(
        state,
        new UnknownRecordTypeError({
          message: `Line ${lineNumber}: unknown record type "${rawRecordType}". Expected one of ${RECORD_TYPE_LIST}.`,
          lineNumber,
          recordType: rawRecordType,
        })
      );
      continue;
    }

    if (RECORD_TYPES[recordType].counted) state.countedRecords++;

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
        const movementRecordType = `2.${articleCode}`;
        if (articleCode === '1' || articleCode === '2' || articleCode === '3') {
          if (Predicate.isNull(oldBalance)) {
            fail(
              state,
              new RecordOrderError({
                message: `${where(lineNumber, movementRecordType)}: movement record ${movementRecordType} must follow the old balance record 1.`,
                lineNumber,
                recordType: movementRecordType,
              })
            );
          }
          if (Predicate.isNotNull(newBalance)) {
            fail(
              state,
              new RecordOrderError({
                message: `${where(lineNumber, movementRecordType)}: movement record ${movementRecordType} must precede the new balance record 8.`,
                lineNumber,
                recordType: movementRecordType,
              })
            );
          }
        }

        if (articleCode === '1') {
          const movement = parseMovement(state, lineNumber, line);
          if (Predicate.isNotNull(movement)) {
            movements.push(movement);
            movementsByKey.set(detailKey(movement.sequenceNumber, movement.detailNumber), movement);
            movementsBySequence.set(movement.sequenceNumber, movement);
          }
          return;
        }

        if (articleCode === '2' || articleCode === '3') {
          const sequenceNumber = integerField(state, lineNumber, movementRecordType, line, 3, 6, 'sequence number');
          const detailNumber = integerField(state, lineNumber, movementRecordType, line, 7, 10, 'detail number');
          if (Predicate.isNull(sequenceNumber) || Predicate.isNull(detailNumber)) return;

          const movement = movementsByKey.get(detailKey(sequenceNumber, detailNumber));
          if (Predicate.isUndefined(movement)) {
            fail(
              state,
              new OrphanRecordError({
                message: `${where(lineNumber, movementRecordType)}: no movement record 2.1 with sequence number ${sequenceNumber} and detail number ${detailNumber} precedes this record.`,
                lineNumber,
                recordType: movementRecordType,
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
          const movement = movementsByKey.get(detailKey(sequenceNumber, detailNumber)) ?? movementsBySequence.get(sequenceNumber);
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
          lastInformationByKey.set(detailKey(sequenceNumber, detailNumber), information);
          return;
        }

        const information = lastInformationByKey.get(detailKey(sequenceNumber, detailNumber));
        if (Predicate.isUndefined(information)) {
          fail(
            state,
            new OrphanRecordError({
              message: `${where(lineNumber, `3.${articleCode}`)}: no information record 3.1 with sequence number ${sequenceNumber} and detail number ${detailNumber} precedes this continuation record.`,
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
        if (!sawRecord8) {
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
        sawRecord8 = true;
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
          return;
        }
        newBalance = parseNewBalance(state, lineNumber, line, oldBalance.account.structure);
      }),

      Match.when(TRAILER_RECORD_TYPE, () => {
        trailer = parseTrailer(state, lineNumber, line);
      }),

      Match.exhaustive
    );
  }

  const completedMovements = movements.map(movement => toMovement(movement, state));

  if (Predicate.isNull(header)) {
    fail(state, new MissingRecordError({ message: 'Missing required header record 0.', recordType: '0' }));
  }

  if (Predicate.isNull(oldBalance)) {
    fail(state, new MissingRecordError({ message: 'Missing required old balance record 1.', recordType: '1' }));
  }

  if (movements.length > 0 && !sawRecord8) {
    fail(state, new MissingRecordError({ message: 'Missing required new balance record 8 for a file containing movements.', recordType: '8' }));
  }

  if (Predicate.isNull(trailer)) {
    fail(state, new MissingRecordError({ message: 'Missing required trailer record 9.', recordType: '9' }));
  }

  const freeCommunications: Array<CodaFreeCommunication> = [...freeCommunicationChunks.entries()].map(
    ([sequenceNumber, chunks]) =>
      new CodaFreeCommunication({
        sequenceNumber,
        text: chunks
          .map(chunk => chunk.trimEnd())
          .join('')
          .trim(),
      })
  );

  const document = { header, oldBalance, movements: completedMovements, newBalance, freeCommunications, trailer };

  const decoded = Schema.decodeResult(CodaDocument)(document);
  if (Result.isFailure(decoded)) {
    fail(state, new SchemaValidationError({ message: `CODA document failed schema validation: ${decoded.failure.message}` }));
    return Result.fail(state.errors);
  }

  if (state.errors.length > 0) return Result.fail(state.errors);
  return Result.succeed(decoded.success);
};

class StatementBlock extends Schema.Class<StatementBlock>('StatementBlock')({ lines: Schema.Array(Schema.String), startLine: Schema.Int }) {}

const splitStatements = (lines: ReadonlyArray<string>): Array<StatementBlock> => {
  const blocks: Array<StatementBlock> = [];
  let start = 0;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    if (line.length === RECORD_LENGTH && at(line, 1) === TRAILER_RECORD_TYPE) {
      blocks.push(new StatementBlock({ lines: lines.slice(start, index + 1), startLine: start + 1 }));
      start = index + 1;
    }
  }

  if (start < lines.length || blocks.length === 0) {
    blocks.push(new StatementBlock({ lines: lines.slice(start), startLine: start + 1 }));
  }

  return blocks;
};

/**
 * @description Parses a physical CODA file. A physical file may contain several logical statements; on success each is returned in file order. Every
 * problem found is collected on failure.
 */
export const parseCodaResult = (input: string, options?: CodaParseOptions): CodaParseResult => {
  const yearBase = options?.yearBase ?? DEFAULT_YEAR_BASE;
  const lines = input.replace(/^\uFEFF/, '').split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();

  const results = splitStatements(lines).map(block => ({
    startLine: block.startLine,
    result: parseStatement(block.lines, block.startLine, yearBase),
  }));

  const documents = results.flatMap(({ result }) => (Result.isSuccess(result) ? [result.success] : []));
  const errors = results.flatMap(({ result }) => (Result.isFailure(result) ? [...result.failure] : []));

  for (let index = 0; index < results.length; index++) {
    const current = results[index]!.result;
    if (Result.isFailure(current)) continue;

    const trailer = current.success.trailer;
    const next = results[index + 1];

    if (trailer?.multipleFileCode === 1 && Predicate.isUndefined(next)) {
      const lineNumber = trailer.lineNumber;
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

    if (trailer?.multipleFileCode === 2 && Predicate.isNotUndefined(next)) {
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

  return errors.length > 0 ? Result.fail(errors) : Result.succeed(documents);
};

/**
 * @description Effect wrapper around {@link parseCodaResult}. It fails with a {@link CodaParsingError} when at least one problem was found; the
 * wrapped `reason` is the first problem. Use `parseCodaResult` when every reason is needed.
 */
export const parseCoda = (input: string, options?: CodaParseOptions): Effect.Effect<ReadonlyArray<CodaDocument>, CodaParsingError> =>
  Effect.suspend(() => {
    const result = parseCodaResult(input, options);
    if (Result.isSuccess(result)) return Effect.succeed(result.success);

    const errors = result.failure;
    const first = errors[0]!;
    return Effect.fail(
      new CodaParsingError({
        message: `CODA parsing failed with ${errors.length} ${errors.length === 1 ? 'error' : 'errors'}: ${first.message}`,
        reason: first.reason,
      })
    );
  });
