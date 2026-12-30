import * as Number from 'effect/Number';
import * as Option from 'effect/Option';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

import type { CodaStructuredCommunication } from './schema.ts';

import { CodaDate, Country, Currency, DEFAULT_YEAR_BASE, DigitText, MinimumFlag, Time, at, decodeField } from './fields.ts';
import {
  CodaAtmPosDebit,
  CodaBillInterest,
  CodaCalculation,
  CodaClosing,
  CodaCommercialBill,
  CodaCredit,
  CodaCreditCard,
  CodaCreditorReference,
  CodaFeesAndCommissions,
  CodaOriginalAmount,
  CodaPosCredit,
  CodaPosGlobalisation,
  CodaReconstitutedStructuredCommunication,
  CodaReferenceNumber,
  CodaSepaDirectDebit,
  CodaStructuredCommunicationReference,
  CodaTermInvestment,
  CodaTerminalCashDeposit,
  CodaUnknownStructured,
} from './schema.ts';

export class StructuredFieldIssue
  extends /*@__PURE__*/ Schema.Opaque<StructuredFieldIssue, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({ field: Schema.String, value: Schema.String, expected: Schema.String })
  ) {}

export type StructuredDecodeResult = Result.Result<CodaStructuredCommunication, ReadonlyArray<typeof StructuredFieldIssue.Encoded>>;

export class StructuredDecodeOptions
  extends /*@__PURE__*/ Schema.Opaque<StructuredDecodeOptions, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      /**
       * @description Base year added to the two-digit year. CODA only defines DDMMYY, so the century is an application choice. Defaults to
       * {@link DEFAULT_YEAR_BASE}.
       */
      yearBase: /*@__PURE__*/ Schema.optionalKey(Schema.Int),
    })
  ) {}

interface Reader {
  readonly issues: Array<typeof StructuredFieldIssue.Encoded>;
  readonly payload: string;
  readonly yearBase: number;
}

const readText = (reader: Reader, start: number, end: number = start): string => String.trim(at(reader.payload, start, end));

const readReport = (reader: Reader, field: string, value: string, expected: string): void => {
  reader.issues.push({ field, value, expected });
};

const readDigits = (reader: Reader, field: string, start: number, end: number): Option.Option<string> => {
  const value = readText(reader, start, end);
  if (value === '') return Option.none();

  const parsed = decodeField(DigitText, value);
  if (Result.isFailure(parsed)) {
    readReport(reader, field, value, parsed.failure);
    return Option.none();
  }
  return Option.some(parsed.success);
};

const readInteger = (reader: Reader, field: string, start: number, end: number): Option.Option<number> => {
  const value = readDigits(reader, field, start, end);
  return Option.isNone(value) ? Option.none() : Number.parse(value.value);
};

const readAmount = (reader: Reader, field: string, start: number, end: number): Option.Option<number> =>
  Option.map(readInteger(reader, field, start, end), value => value / 1000);

const readRate = (reader: Reader, field: string, start: number, end: number): Option.Option<number> =>
  Option.map(readInteger(reader, field, start, end), value => value / 100_000_000);

const readScaled = (reader: Reader, field: string, start: number, end: number, decimals: number): Option.Option<number> =>
  Option.map(readInteger(reader, field, start, end), value => value / 10 ** decimals);

const readDate = (reader: Reader, field: string, start: number, end: number, allowNoFixedTerm = false): Option.Option<string> => {
  const value = readText(reader, start, end);
  if (value === '' || value === '000000') return Option.none();
  if (allowNoFixedTerm && value === '999999') return Option.none();

  const parsed = decodeField(CodaDate(reader.yearBase), value);
  if (Result.isFailure(parsed)) {
    readReport(reader, field, value, parsed.failure);
    return Option.none();
  }

  return Option.some(parsed.success);
};

const readTime = (reader: Reader, field: string, start: number, end: number): Option.Option<string> => {
  const value = readText(reader, start, end);
  if (value === '') return Option.none();

  const parsed = decodeField(Time, value);
  if (Result.isFailure(parsed)) {
    readReport(reader, field, value, parsed.failure);
    return Option.none();
  }

  return Option.some(parsed.success);
};

const readMinimum = (reader: Reader, field: string, position: number): Option.Option<boolean> => {
  const value = readText(reader, position);
  if (value === '') return Option.none();

  const parsed = decodeField(MinimumFlag, value);
  if (Result.isFailure(parsed)) {
    readReport(reader, field, value, parsed.failure);
    return Option.none();
  }

  return Option.some(parsed.success);
};

const readCurrency = (reader: Reader, field: string, start: number, end: number): Option.Option<string> => {
  const value = readText(reader, start, end);
  if (value === '') return Option.none();

  const parsed = decodeField(Currency, value);
  if (Result.isFailure(parsed)) {
    readReport(reader, field, value, parsed.failure);
    return Option.none();
  }
  return Option.some(parsed.success);
};

const readCountry = (reader: Reader, field: string, start: number, end: number): Option.Option<string> => {
  const value = readText(reader, start, end);
  if (value === '') return Option.none();

  const parsed = decodeField(Country, value);
  if (Result.isFailure(parsed)) {
    readReport(reader, field, value, parsed.failure);
    return Option.none();
  }
  return Option.some(parsed.success);
};

const readOptionalText = (reader: Reader, start: number, end: number): Option.Option<string> =>
  Option.some(readText(reader, start, end)).pipe(Option.filter(value => value !== ''));

const createReader = (payload: string, yearBase: number): Reader => ({ issues: [], payload, yearBase });

const ogmValid = (reference: string): boolean => {
  if (!/^\d{12}$/.test(reference)) return false;

  const base = Option.getOrThrow(Number.parse(String.slice(0, 10)(reference)));
  const checkDigits = Option.getOrThrow(Number.parse(String.slice(10)(reference)));

  const remainder = base % 97;

  return (remainder === 0 ? 97 : remainder) === checkDigits;
};

const creditorReferenceValid = (reference: string): boolean => {
  const normalized = String.toUpperCase(String.replaceAll(/\s+/g, '')(reference));
  if (!/^RF\d{2}[A-Z0-9]{1,21}$/.test(normalized)) return false;

  const rearranged = String.concat(String.slice(4)(normalized), String.slice(0, 4)(normalized));
  let remainder = 0;

  for (const character of rearranged) {
    const code = Option.getOrThrow(String.charCodeAt(0)(character));

    const digits = /\d/.test(character) ? character : `${code - 55}`;
    for (const digit of digits) {
      const value = Option.getOrThrow(Number.parse(digit));
      remainder = (remainder * 10 + value) % 97;
    }
  }

  return remainder === 1;
};

type FormatDecoder = (reader: Reader, payload: string, format: string) => CodaStructuredCommunication;

// The structured schemas model an absent field as `null`; the reader models it as `Option`.
const decodeOgm: FormatDecoder = (reader, _payload, format) => {
  const reference = readText(reader, 1, 12);
  const valid = ogmValid(reference);

  if (!/^\d{12}$/.test(reference)) {
    readReport(reader, 'reference', reference, 'must be a 12-digit structured communication');
  } else if (!valid) {
    readReport(reader, 'reference', reference, 'must be a valid structured communication (check digits do not match)');
  }

  return format === '101'
    ? CodaStructuredCommunicationReference.make({ reference, valid })
    : CodaReconstitutedStructuredCommunication.make({ reference, valid });
};

// One entry per Annex III format code; the offsets are the fixed-width layout of that code.
const FORMAT_DECODERS: Readonly<Record<string, FormatDecoder>> = {
  '100': (reader, payload) => {
    const reference = String.trim(payload);
    const valid = creditorReferenceValid(reference);

    if (!valid) readReport(reader, 'reference', reference, 'must be a valid ISO 11649 creditor reference');

    return CodaCreditorReference.make({ reference, valid });
  },

  '101': decodeOgm,
  '102': decodeOgm,

  '103': reader => {
    const reference = readText(reader, 1, 12);

    if (!/^\d{12}$/.test(reference)) readReport(reader, 'reference', reference, 'must be a 12-digit number');

    return CodaReferenceNumber.make({ reference });
  },

  '105': reader =>
    CodaOriginalAmount.make({
      _tag: 'originalAmount',
      amount: Option.getOrNull(readAmount(reader, 'amount', 1, 15)),
      originalAmount: Option.getOrNull(readAmount(reader, 'originalAmount', 16, 30)),
      rate: Option.getOrNull(readRate(reader, 'rate', 31, 42)),
      currency: Option.getOrNull(readCurrency(reader, 'currency', 43, 45)),
      communication: readText(reader, 46, 57),
      country: Option.getOrNull(readCountry(reader, 'country', 58, 59)),
      eurAmount: Option.getOrNull(readAmount(reader, 'eurAmount', 60, 74)),
    }),

  '106': reader =>
    CodaCalculation.make({
      _tag: 'calculation',
      amount: Option.getOrNull(readAmount(reader, 'amount', 1, 15)),
      baseAmount: Option.getOrNull(readAmount(reader, 'baseAmount', 16, 30)),
      percentage: Option.getOrNull(readRate(reader, 'percentage', 31, 42)),
      minimum: Option.getOrNull(readMinimum(reader, 'minimum', 43)),
      eurAmount: Option.getOrNull(readAmount(reader, 'eurAmount', 44, 58)),
    }),

  '108': reader =>
    CodaClosing.make({
      _tag: 'closing',
      amount: Option.getOrNull(readAmount(reader, 'amount', 1, 15)),
      interestBasis: Option.getOrNull(readAmount(reader, 'interestBasis', 16, 30)),
      interestRate: Option.getOrNull(readRate(reader, 'interestRate', 31, 42)),
      from: Option.getOrNull(readDate(reader, 'from', 43, 48)),
      to: Option.getOrNull(readDate(reader, 'to', 49, 54)),
    }),

  '111': reader =>
    CodaPosGlobalisation.make({
      _tag: 'posGlobalisation',
      cardScheme: Option.getOrNull(readInteger(reader, 'cardScheme', 1, 1)),
      posNumber: Option.getOrNull(readOptionalText(reader, 2, 7)),
      periodNumber: Option.getOrNull(readInteger(reader, 'periodNumber', 8, 10)),
      firstSequenceNumber: Option.getOrNull(readInteger(reader, 'firstSequenceNumber', 11, 16)),
      firstDate: Option.getOrNull(readDate(reader, 'firstDate', 17, 22)),
      lastSequenceNumber: Option.getOrNull(readInteger(reader, 'lastSequenceNumber', 23, 28)),
      lastDate: Option.getOrNull(readDate(reader, 'lastDate', 29, 34)),
      transactionType: Option.getOrNull(readInteger(reader, 'transactionType', 35, 35)),
      terminalName: Option.getOrNull(readOptionalText(reader, 36, 51)),
      terminalCity: Option.getOrNull(readOptionalText(reader, 52, 61)),
    }),

  '113': reader =>
    CodaAtmPosDebit.make({
      _tag: 'atmPosDebit',
      pan: Option.getOrNull(readDigits(reader, 'pan', 1, 16)),
      cardScheme: Option.getOrNull(readInteger(reader, 'cardScheme', 17, 17)),
      terminalNumber: Option.getOrNull(readDigits(reader, 'terminalNumber', 18, 23)),
      sequenceNumber: Option.getOrNull(readInteger(reader, 'sequenceNumber', 24, 29)),
      date: Option.getOrNull(readDate(reader, 'date', 30, 35)),
      time: Option.getOrNull(readTime(reader, 'time', 36, 39)),
      transactionType: Option.getOrNull(readInteger(reader, 'transactionType', 40, 40)),
      terminalName: Option.getOrNull(readOptionalText(reader, 41, 56)),
      terminalCity: Option.getOrNull(readOptionalText(reader, 57, 66)),
      originalAmount: Option.getOrNull(readAmount(reader, 'originalAmount', 67, 81)),
      rate: Option.getOrNull(readRate(reader, 'rate', 82, 93)),
      currency: Option.getOrNull(readCurrency(reader, 'currency', 94, 96)),
      volume: Option.getOrNull(readScaled(reader, 'volume', 97, 101, 2)),
      productCode: Option.getOrNull(readInteger(reader, 'productCode', 102, 103)),
      unitPrice: Option.getOrNull(readScaled(reader, 'unitPrice', 104, 108, 3)),
    }),

  '114': reader =>
    CodaPosCredit.make({
      _tag: 'posCredit',
      cardScheme: Option.getOrNull(readInteger(reader, 'cardScheme', 1, 1)),
      posNumber: Option.getOrNull(readOptionalText(reader, 2, 7)),
      periodNumber: Option.getOrNull(readInteger(reader, 'periodNumber', 8, 10)),
      sequenceNumber: Option.getOrNull(readInteger(reader, 'sequenceNumber', 11, 16)),
      date: Option.getOrNull(readDate(reader, 'date', 17, 22)),
      time: Option.getOrNull(readTime(reader, 'time', 23, 26)),
      transactionType: Option.getOrNull(readInteger(reader, 'transactionType', 27, 27)),
      terminalName: Option.getOrNull(readOptionalText(reader, 28, 43)),
      terminalCity: Option.getOrNull(readOptionalText(reader, 44, 53)),
      reference: readText(reader, 54, 69),
    }),

  '115': reader =>
    CodaTerminalCashDeposit.make({
      _tag: 'terminalCashDeposit',
      pan: Option.getOrNull(readDigits(reader, 'pan', 1, 16)),
      cardScheme: Option.getOrNull(readInteger(reader, 'cardScheme', 17, 17)),
      terminalNumber: Option.getOrNull(readDigits(reader, 'terminalNumber', 18, 23)),
      sequenceNumber: Option.getOrNull(readInteger(reader, 'sequenceNumber', 24, 29)),
      paymentDate: Option.getOrNull(readDate(reader, 'paymentDate', 30, 35)),
      time: Option.getOrNull(readTime(reader, 'time', 36, 39)),
      validationDate: Option.getOrNull(readDate(reader, 'validationDate', 40, 45)),
      validationSequenceNumber: Option.getOrNull(readInteger(reader, 'validationSequenceNumber', 46, 51)),
      originalAmount: Option.getOrNull(readAmount(reader, 'originalAmount', 52, 66)),
      conformityCode: Option.getOrNull(readOptionalText(reader, 67, 67)),
      terminalName: Option.getOrNull(readOptionalText(reader, 68, 83)),
      terminalCity: Option.getOrNull(readOptionalText(reader, 84, 93)),
      message: readText(reader, 94, 105),
    }),

  '121': reader =>
    CodaCommercialBill.make({
      _tag: 'commercialBill',
      amount: Option.getOrNull(readAmount(reader, 'amount', 1, 15)),
      maturityDate: Option.getOrNull(readDate(reader, 'maturityDate', 16, 21)),
      conventionalMaturityDate: Option.getOrNull(readDate(reader, 'conventionalMaturityDate', 22, 27)),
      issueDate: Option.getOrNull(readDate(reader, 'issueDate', 28, 33)),
      companyNumber: Option.getOrNull(readDigits(reader, 'companyNumber', 34, 44)),
      currency: Option.getOrNull(readCurrency(reader, 'currency', 45, 47)),
      billNumber: Option.getOrNull(readOptionalText(reader, 51, 63)),
      exchangeRate: Option.getOrNull(readRate(reader, 'exchangeRate', 64, 75)),
    }),

  '122': reader =>
    CodaBillInterest.make({
      _tag: 'billInterest',
      days: Option.getOrNull(readInteger(reader, 'days', 1, 4)),
      interestRate: Option.getOrNull(readRate(reader, 'interestRate', 5, 16)),
      baseAmount: Option.getOrNull(readAmount(reader, 'baseAmount', 17, 31)),
      minimum: Option.getOrNull(readMinimum(reader, 'minimum', 32)),
      billNumber: Option.getOrNull(readOptionalText(reader, 33, 45)),
      maturityDate: Option.getOrNull(readDate(reader, 'maturityDate', 46, 51)),
    }),

  '123': reader =>
    CodaFeesAndCommissions.make({
      _tag: 'feesAndCommissions',
      startDate: Option.getOrNull(readDate(reader, 'startDate', 1, 6)),
      maturityDate: Option.getOrNull(readDate(reader, 'maturityDate', 7, 12, true)),
      baseAmount: Option.getOrNull(readAmount(reader, 'baseAmount', 13, 27)),
      percentage: Option.getOrNull(readRate(reader, 'percentage', 28, 39)),
      termDays: Option.getOrNull(readInteger(reader, 'termDays', 40, 43)),
      minimum: Option.getOrNull(readMinimum(reader, 'minimum', 44)),
      guaranteeNumber: Option.getOrNull(readOptionalText(reader, 45, 57)),
    }),

  '124': reader =>
    CodaCreditCard.make({
      _tag: 'creditCard',
      pan: Option.getOrNull(readDigits(reader, 'pan', 1, 20)),
      issuingInstitution: Option.getOrNull(readInteger(reader, 'issuingInstitution', 21, 21)),
      invoiceNumber: Option.getOrNull(readOptionalText(reader, 22, 33)),
      identificationNumber: Option.getOrNull(readOptionalText(reader, 34, 48)),
      date: Option.getOrNull(readDate(reader, 'date', 49, 54)),
    }),

  '125': reader =>
    CodaCredit.make({
      _tag: 'credit',
      accountNumber: Option.getOrNull(readDigits(reader, 'accountNumber', 1, 12)),
      extension: Option.getOrNull(readOptionalText(reader, 13, 27)),
      oldBalance: Option.getOrNull(readAmount(reader, 'oldBalance', 28, 42)),
      newBalance: Option.getOrNull(readAmount(reader, 'newBalance', 43, 57)),
      foreignAmount: Option.getOrNull(readAmount(reader, 'foreignAmount', 58, 72)),
      currency: Option.getOrNull(readCurrency(reader, 'currency', 73, 75)),
      startDate: Option.getOrNull(readDate(reader, 'startDate', 76, 81)),
      endDate: Option.getOrNull(readDate(reader, 'endDate', 82, 87)),
      rate: Option.getOrNull(readRate(reader, 'rate', 88, 99)),
      transactionReference: Option.getOrNull(readOptionalText(reader, 100, 112)),
    }),

  '126': reader =>
    CodaTermInvestment.make({
      _tag: 'termInvestment',
      depositNumber: Option.getOrNull(readOptionalText(reader, 1, 15)),
      depositAmount: Option.getOrNull(readAmount(reader, 'depositAmount', 16, 30)),
      accountCurrencyAmount: Option.getOrNull(readAmount(reader, 'accountCurrencyAmount', 31, 45)),
      startDate: Option.getOrNull(readDate(reader, 'startDate', 46, 51)),
      endDate: Option.getOrNull(readDate(reader, 'endDate', 52, 57)),
      interestRate: Option.getOrNull(readRate(reader, 'interestRate', 58, 69)),
      interestAmount: Option.getOrNull(readAmount(reader, 'interestAmount', 70, 84)),
      currency: Option.getOrNull(readCurrency(reader, 'currency', 85, 87)),
      rate: Option.getOrNull(readRate(reader, 'rate', 88, 99)),
    }),

  '127': reader =>
    CodaSepaDirectDebit.make({
      _tag: 'sepaDirectDebit',
      settlementDate: Option.getOrNull(readDate(reader, 'settlementDate', 1, 6)),
      directDebitType: Option.getOrNull(readInteger(reader, 'directDebitType', 7, 7)),
      scheme: Option.getOrNull(readInteger(reader, 'scheme', 8, 8)),
      paymentStatus: Option.getOrNull(readInteger(reader, 'paymentStatus', 9, 9)),
      creditorId: readText(reader, 10, 44),
      mandateReference: readText(reader, 45, 79),
      communication: readText(reader, 80, 141),
      rTransactionType: Option.getOrNull(readOptionalText(reader, 142, 142)),
      reason: Option.getOrNull(readOptionalText(reader, 143, 146)),
    }),
};

// Minimum payload length per Annex III format: the end position of the last field the decoder validates or requires.
// Trailing optional text fields (e.g. terminal city) are excluded so a payload trimmed after the last meaningful field still decodes.
const MINIMUM_PAYLOAD_LENGTHS: Readonly<Record<string, number>> = {
  '100': 5,
  '101': 12,
  '102': 12,
  '103': 12,
  '105': 74,
  '106': 58,
  '108': 54,
  '111': 35,
  '113': 108,
  '114': 69,
  '115': 105,
  '121': 75,
  '122': 51,
  '123': 44,
  '124': 54,
  '125': 99,
  '126': 99,
  '127': 141,
};

/**
 * @description Decodes the payload of a structured CODA communication. Unknown formats are kept as `unknownStructured` so newer bank formats do not
 * break parsing. Malformed fields are reported individually in `issues` and decoded as null. A known format with a payload shorter than its Annex III
 * layout fails with a single `payload` issue instead of decoding blank fields as null.
 */
export function decodeStructuredCommunication(
  payload: string,
  options?: typeof StructuredDecodeOptions.Encoded
): (format: string) => StructuredDecodeResult;
export function decodeStructuredCommunication(
  format: string,
  payload: string,
  options?: typeof StructuredDecodeOptions.Encoded
): StructuredDecodeResult;
export function decodeStructuredCommunication(
  formatOrPayload: string,
  payloadOrOptions?: string | typeof StructuredDecodeOptions.Encoded,
  maybeOptions?: typeof StructuredDecodeOptions.Encoded
): StructuredDecodeResult | ((format: string) => StructuredDecodeResult) {
  if (typeof payloadOrOptions !== 'string') {
    const payload = formatOrPayload;
    const options = payloadOrOptions;
    return format => decodeStructuredCommunication(format, payload, options);
  }
  const format = formatOrPayload;
  const payload = payloadOrOptions;
  const options = maybeOptions;
  const decoder = FORMAT_DECODERS[format];
  if (decoder === undefined) return Result.succeed(CodaUnknownStructured.make({ format, raw: payload }));

  const minimumLength = MINIMUM_PAYLOAD_LENGTHS[format];
  if (minimumLength !== undefined && payload.length < minimumLength) {
    return Result.fail([{ field: 'payload', value: payload, expected: `must be at least ${minimumLength} characters for format ${format}` }]);
  }

  const reader = createReader(payload, options?.yearBase ?? DEFAULT_YEAR_BASE);
  const value = decoder(reader, payload, format);

  return reader.issues.length > 0 ? Result.fail(reader.issues) : Result.succeed(value);
}
