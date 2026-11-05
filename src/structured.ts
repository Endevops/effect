import { Match, Predicate } from 'effect';

import type { CodaStructuredCommunication } from './schema.ts';

export interface StructuredFieldIssue {
  readonly field: string;
  readonly value: string;
  readonly expected: string;
}

export interface StructuredDecodeResult {
  readonly value: CodaStructuredCommunication;
  readonly issues: ReadonlyArray<StructuredFieldIssue>;
}

export interface StructuredDecodeOptions {
  /**
   * @description Base year added to the two-digit year. CODA only defines DDMMYY, so the century is an application choice. Defaults to 2000.
   */
  readonly yearBase?: number;
}

interface Reader {
  readonly issues: Array<StructuredFieldIssue>;
  text(start: number, end?: number): string;
  optionalText(start: number, end: number): string | null;
  digits(field: string, start: number, end: number): string | null;
  integer(field: string, start: number, end: number): number | null;
  amount(field: string, start: number, end: number): number | null;
  rate(field: string, start: number, end: number): number | null;
  scaled(field: string, start: number, end: number, decimals: number): number | null;
  date(field: string, start: number, end: number, allowNoFixedTerm?: boolean): string | null;
  time(field: string, start: number, end: number): string | null;
  minimum(field: string, position: number): boolean | null;
  currency(field: string, start: number, end: number): string | null;
  country(field: string, start: number, end: number): string | null;
}

const padded = (value: string, length: number): string => value.padEnd(length, ' ');

const createReader = (payload: string, yearBase: number): Reader => {
  const issues: Array<StructuredFieldIssue> = [];

  const raw = (start: number, end: number = start): string => payload.slice(start - 1, end);
  const text = (start: number, end: number = start): string => raw(start, end).trim();

  const report = (field: string, value: string, expected: string): void => {
    issues.push({ field, value, expected });
  };

  const digits = (field: string, start: number, end: number): string | null => {
    const value = text(start, end);
    if (value === '') return null;
    if (!/^\d+$/.test(value)) {
      report(field, value, 'must contain digits only');
      return null;
    }
    return value;
  };

  const integer = (field: string, start: number, end: number): number | null => {
    const value = digits(field, start, end);
    return Predicate.isNull(value) ? null : Number(value);
  };

  const amount = (field: string, start: number, end: number): number | null => {
    const value = integer(field, start, end);
    return Predicate.isNull(value) ? null : value / 1000;
  };

  const rate = (field: string, start: number, end: number): number | null => {
    const value = integer(field, start, end);
    return Predicate.isNull(value) ? null : value / 100_000_000;
  };

  const scaled = (field: string, start: number, end: number, decimals: number): number | null => {
    const value = integer(field, start, end);
    return Predicate.isNull(value) ? null : value / 10 ** decimals;
  };

  const date = (field: string, start: number, end: number, allowNoFixedTerm = false): string | null => {
    const value = text(start, end);
    if (value === '' || value === '000000') return null;
    if (allowNoFixedTerm && value === '999999') return null;

    if (!/^\d{6}$/.test(value)) {
      report(field, value, 'must be a DDMMYY date');
      return null;
    }

    const day = Number(value.slice(0, 2));
    const month = Number(value.slice(2, 4));
    const year = yearBase + Number(value.slice(4, 6));
    const parsed = new Date(Date.UTC(year, month - 1, day));

    if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
      report(field, value, 'must be a valid DDMMYY date');
      return null;
    }

    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };

  const time = (field: string, start: number, end: number): string | null => {
    const value = text(start, end);
    if (value === '') return null;

    if (!/^\d{4}$/.test(value)) {
      report(field, value, 'must be a HHMM time');
      return null;
    }

    const hours = Number(value.slice(0, 2));
    const minutes = Number(value.slice(2, 4));
    if (hours > 23 || minutes > 59) {
      report(field, value, 'must be a valid HHMM time');
      return null;
    }

    return `${value.slice(0, 2)}:${value.slice(2, 4)}`;
  };

  const minimum = (field: string, position: number): boolean | null => {
    const value = text(position);
    if (value === '') return null;
    if (value === '1') return true;
    if (value === '2') return false;

    report(field, value, 'must be 1 (minimum applicable) or 2 (minimum not applicable)');
    return null;
  };

  const currency = (field: string, start: number, end: number): string | null => {
    const value = text(start, end);
    if (value === '') return null;
    if (!/^[A-Z]{3}$/.test(value)) {
      report(field, value, 'must be a 3-letter ISO currency code');
      return null;
    }
    return value;
  };

  const country = (field: string, start: number, end: number): string | null => {
    const value = text(start, end);
    if (value === '') return null;
    if (!/^[A-Z]{2}$/.test(value)) {
      report(field, value, 'must be a 2-letter ISO country code');
      return null;
    }
    return value;
  };

  return {
    issues,
    text,
    optionalText: (start, end) => text(start, end) || null,
    digits,
    integer,
    amount,
    rate,
    scaled,
    date,
    time,
    minimum,
    currency,
    country,
  };
};

const ogmValid = (reference: string): boolean => {
  if (!/^\d{12}$/.test(reference)) return false;

  const base = Number(reference.slice(0, 10));
  const checkDigits = Number(reference.slice(10));
  const remainder = base % 97;

  return (remainder === 0 ? 97 : remainder) === checkDigits;
};

const creditorReferenceValid = (reference: string): boolean => {
  const normalized = reference.replace(/\s+/g, '').toUpperCase();
  if (!/^RF\d{2}[A-Z0-9]{1,21}$/.test(normalized)) return false;

  const rearranged = normalized.slice(4) + normalized.slice(0, 4);
  let remainder = 0;

  for (const character of rearranged) {
    const digits = /\d/.test(character) ? character : String(character.charCodeAt(0) - 55);
    for (const digit of digits) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }

  return remainder === 1;
};

/**
 * @description Decodes the payload of a structured CODA communication. Unknown formats are kept as `unknownStructured` so newer bank formats do not
 * break parsing. Malformed fields are reported individually in `issues` and decoded as null.
 */
export const decodeStructuredCommunication = (format: string, payload: string, options?: StructuredDecodeOptions): StructuredDecodeResult => {
  const yearBase = options?.yearBase ?? 2000;

  return Match.value(format).pipe(
    Match.withReturnType<StructuredDecodeResult>(),
    Match.when('100', () => {
      const reader = createReader(payload, yearBase);
      const reference = payload.trim();
      const valid = creditorReferenceValid(reference);

      if (!valid) {
        reader.issues.push({ field: 'reference', value: reference, expected: 'must be a valid ISO 11649 creditor reference' });
      }

      return { value: { _tag: 'creditorReference', reference, valid }, issues: reader.issues };
    }),

    Match.whenOr('101', '102', () => {
      const reader = createReader(padded(payload, 12), yearBase);
      const reference = reader.text(1, 12);
      const valid = ogmValid(reference);

      if (!/^\d{12}$/.test(reference)) {
        reader.issues.push({ field: 'reference', value: reference, expected: 'must be a 12-digit structured communication' });
      } else if (!valid) {
        reader.issues.push({
          field: 'reference',
          value: reference,
          expected: 'must be a valid structured communication (check digits do not match)',
        });
      }

      return {
        value: { _tag: format === '101' ? 'structuredCommunication' : 'reconstitutedStructuredCommunication', reference, valid },
        issues: reader.issues,
      };
    }),

    Match.when('103', () => {
      const reader = createReader(padded(payload, 12), yearBase);
      const reference = reader.text(1, 12);

      if (!/^\d{12}$/.test(reference)) {
        reader.issues.push({ field: 'reference', value: reference, expected: 'must be a 12-digit number' });
      }

      return { value: { _tag: 'referenceNumber', reference }, issues: reader.issues };
    }),

    Match.when('105', () => {
      const reader = createReader(padded(payload, 74), yearBase);
      return {
        value: {
          _tag: 'originalAmount',
          amount: reader.amount('amount', 1, 15),
          originalAmount: reader.amount('originalAmount', 16, 30),
          rate: reader.rate('rate', 31, 42),
          currency: reader.currency('currency', 43, 45),
          communication: reader.text(46, 57),
          country: reader.country('country', 58, 59),
          eurAmount: reader.amount('eurAmount', 60, 74),
        },
        issues: reader.issues,
      };
    }),

    Match.when('106', () => {
      const reader = createReader(padded(payload, 58), yearBase);
      return {
        value: {
          _tag: 'calculation',
          amount: reader.amount('amount', 1, 15),
          baseAmount: reader.amount('baseAmount', 16, 30),
          percentage: reader.rate('percentage', 31, 42),
          minimum: reader.minimum('minimum', 43),
          eurAmount: reader.amount('eurAmount', 44, 58),
        },
        issues: reader.issues,
      };
    }),

    Match.when('108', () => {
      const reader = createReader(padded(payload, 54), yearBase);
      return {
        value: {
          _tag: 'closing',
          amount: reader.amount('amount', 1, 15),
          interestBasis: reader.amount('interestBasis', 16, 30),
          interestRate: reader.rate('interestRate', 31, 42),
          from: reader.date('from', 43, 48),
          to: reader.date('to', 49, 54),
        },
        issues: reader.issues,
      };
    }),

    Match.when('111', () => {
      const reader = createReader(padded(payload, 61), yearBase);
      return {
        value: {
          _tag: 'posGlobalisation',
          cardScheme: reader.integer('cardScheme', 1, 1),
          posNumber: reader.optionalText(2, 7),
          periodNumber: reader.integer('periodNumber', 8, 10),
          firstSequenceNumber: reader.integer('firstSequenceNumber', 11, 16),
          firstDate: reader.date('firstDate', 17, 22),
          lastSequenceNumber: reader.integer('lastSequenceNumber', 23, 28),
          lastDate: reader.date('lastDate', 29, 34),
          transactionType: reader.integer('transactionType', 35, 35),
          terminalName: reader.optionalText(36, 51),
          terminalCity: reader.optionalText(52, 61),
        },
        issues: reader.issues,
      };
    }),

    Match.when('113', () => {
      const reader = createReader(padded(payload, 108), yearBase);
      return {
        value: {
          _tag: 'atmPosDebit',
          pan: reader.digits('pan', 1, 16),
          cardScheme: reader.integer('cardScheme', 17, 17),
          terminalNumber: reader.digits('terminalNumber', 18, 23),
          sequenceNumber: reader.integer('sequenceNumber', 24, 29),
          date: reader.date('date', 30, 35),
          time: reader.time('time', 36, 39),
          transactionType: reader.integer('transactionType', 40, 40),
          terminalName: reader.optionalText(41, 56),
          terminalCity: reader.optionalText(57, 66),
          originalAmount: reader.amount('originalAmount', 67, 81),
          rate: reader.rate('rate', 82, 93),
          currency: reader.currency('currency', 94, 96),
          volume: reader.scaled('volume', 97, 101, 2),
          productCode: reader.integer('productCode', 102, 103),
          unitPrice: reader.scaled('unitPrice', 104, 108, 3),
        },
        issues: reader.issues,
      };
    }),

    Match.when('114', () => {
      const reader = createReader(padded(payload, 69), yearBase);
      return {
        value: {
          _tag: 'posCredit',
          cardScheme: reader.integer('cardScheme', 1, 1),
          posNumber: reader.optionalText(2, 7),
          periodNumber: reader.integer('periodNumber', 8, 10),
          sequenceNumber: reader.integer('sequenceNumber', 11, 16),
          date: reader.date('date', 17, 22),
          time: reader.time('time', 23, 26),
          transactionType: reader.integer('transactionType', 27, 27),
          terminalName: reader.optionalText(28, 43),
          terminalCity: reader.optionalText(44, 53),
          reference: reader.text(54, 69),
        },
        issues: reader.issues,
      };
    }),

    Match.when('115', () => {
      const reader = createReader(padded(payload, 105), yearBase);
      return {
        value: {
          _tag: 'terminalCashDeposit',
          pan: reader.digits('pan', 1, 16),
          cardScheme: reader.integer('cardScheme', 17, 17),
          terminalNumber: reader.digits('terminalNumber', 18, 23),
          sequenceNumber: reader.integer('sequenceNumber', 24, 29),
          paymentDate: reader.date('paymentDate', 30, 35),
          time: reader.time('time', 36, 39),
          validationDate: reader.date('validationDate', 40, 45),
          validationSequenceNumber: reader.integer('validationSequenceNumber', 46, 51),
          originalAmount: reader.amount('originalAmount', 52, 66),
          conformityCode: reader.optionalText(67, 67),
          terminalName: reader.optionalText(68, 83),
          terminalCity: reader.optionalText(84, 93),
          message: reader.text(94, 105),
        },
        issues: reader.issues,
      };
    }),

    Match.when('121', () => {
      const reader = createReader(padded(payload, 75), yearBase);
      return {
        value: {
          _tag: 'commercialBill',
          amount: reader.amount('amount', 1, 15),
          maturityDate: reader.date('maturityDate', 16, 21),
          conventionalMaturityDate: reader.date('conventionalMaturityDate', 22, 27),
          issueDate: reader.date('issueDate', 28, 33),
          companyNumber: reader.digits('companyNumber', 34, 44),
          currency: reader.currency('currency', 45, 47),
          billNumber: reader.optionalText(51, 63),
          exchangeRate: reader.rate('exchangeRate', 64, 75),
        },
        issues: reader.issues,
      };
    }),

    Match.when('122', () => {
      const reader = createReader(padded(payload, 51), yearBase);
      return {
        value: {
          _tag: 'billInterest',
          days: reader.integer('days', 1, 4),
          interestRate: reader.rate('interestRate', 5, 16),
          baseAmount: reader.amount('baseAmount', 17, 31),
          minimum: reader.minimum('minimum', 32),
          billNumber: reader.optionalText(33, 45),
          maturityDate: reader.date('maturityDate', 46, 51),
        },
        issues: reader.issues,
      };
    }),

    Match.when('123', () => {
      const reader = createReader(padded(payload, 57), yearBase);
      return {
        value: {
          _tag: 'feesAndCommissions',
          startDate: reader.date('startDate', 1, 6),
          maturityDate: reader.date('maturityDate', 7, 12, true),
          baseAmount: reader.amount('baseAmount', 13, 27),
          percentage: reader.rate('percentage', 28, 39),
          termDays: reader.integer('termDays', 40, 43),
          minimum: reader.minimum('minimum', 44),
          guaranteeNumber: reader.optionalText(45, 57),
        },
        issues: reader.issues,
      };
    }),

    Match.when('124', () => {
      const reader = createReader(padded(payload, 54), yearBase);
      return {
        value: {
          _tag: 'creditCard',
          pan: reader.digits('pan', 1, 20),
          issuingInstitution: reader.integer('issuingInstitution', 21, 21),
          invoiceNumber: reader.optionalText(22, 33),
          identificationNumber: reader.optionalText(34, 48),
          date: reader.date('date', 49, 54),
        },
        issues: reader.issues,
      };
    }),

    Match.when('125', () => {
      const reader = createReader(padded(payload, 112), yearBase);
      return {
        value: {
          _tag: 'credit',
          accountNumber: reader.digits('accountNumber', 1, 12),
          extension: reader.optionalText(13, 27),
          oldBalance: reader.amount('oldBalance', 28, 42),
          newBalance: reader.amount('newBalance', 43, 57),
          foreignAmount: reader.amount('foreignAmount', 58, 72),
          currency: reader.currency('currency', 73, 75),
          startDate: reader.date('startDate', 76, 81),
          endDate: reader.date('endDate', 82, 87),
          rate: reader.rate('rate', 88, 99),
          transactionReference: reader.optionalText(100, 112),
        },
        issues: reader.issues,
      };
    }),

    Match.when('126', () => {
      const reader = createReader(padded(payload, 99), yearBase);
      return {
        value: {
          _tag: 'termInvestment',
          depositNumber: reader.optionalText(1, 15),
          depositAmount: reader.amount('depositAmount', 16, 30),
          accountCurrencyAmount: reader.amount('accountCurrencyAmount', 31, 45),
          startDate: reader.date('startDate', 46, 51),
          endDate: reader.date('endDate', 52, 57),
          interestRate: reader.rate('interestRate', 58, 69),
          interestAmount: reader.amount('interestAmount', 70, 84),
          currency: reader.currency('currency', 85, 87),
          rate: reader.rate('rate', 88, 99),
        },
        issues: reader.issues,
      };
    }),

    Match.when('127', () => {
      const reader = createReader(padded(payload, 146), yearBase);
      return {
        value: {
          _tag: 'sepaDirectDebit',
          settlementDate: reader.date('settlementDate', 1, 6),
          directDebitType: reader.integer('directDebitType', 7, 7),
          scheme: reader.integer('scheme', 8, 8),
          paymentStatus: reader.integer('paymentStatus', 9, 9),
          creditorId: reader.text(10, 44),
          mandateReference: reader.text(45, 79),
          communication: reader.text(80, 141),
          rTransactionType: reader.optionalText(142, 142),
          reason: reader.optionalText(143, 146),
        },
        issues: reader.issues,
      };
    }),

    Match.orElse(() => ({ value: { _tag: 'unknownStructured', format, raw: payload }, issues: [] }))
  );
};
