import { describe, expect, it } from '@effect/vitest';
import { Array, Effect, Number, Option, Predicate, Result, Schema, SchemaIssue, String } from 'effect';
import { readFileSync } from 'node:fs';

import { CodaDocumentsFromString } from '#/index.ts';

import { AccountStructure, at, CodaDate, CodaSignDigit, decodeField, MinimumFlag, parseCodaDate, text, Time } from './fields.ts';
import { decodeCodaResult } from './parser.ts';
import { decodeStructuredCommunication } from './structured.ts';

type DecodeOptions = { readonly yearBase?: number; readonly validateTrailer?: boolean };

const format = SchemaIssue.makeFormatterDefault();

const isSchemaError = Predicate.isTagged('SchemaError');

const encodeCodaSignDigit = Schema.encodeResult(CodaSignDigit);
const encodeAccountStructure = Schema.encodeResult(AccountStructure);
const encodeMinimumFlag = Schema.encodeResult(MinimumFlag);
const encodeTime = Schema.encodeResult(Time);
const encodeCodaDate = Schema.encodeResult(CodaDate(2000));

const success = <A, E>(result: Result.Result<A, E>): A => {
  if (Result.isFailure(result)) throw new Error('Expected success');
  return result.success;
};

const failure = <A, E>(result: Result.Result<A, E>): E => {
  if (Result.isSuccess(result)) throw new Error('Expected failure');
  return result.failure;
};

const issuesOf = (result: Result.Result<unknown, ReadonlyArray<SchemaIssue.Issue>>): ReadonlyArray<SchemaIssue.Issue> =>
  Result.isFailure(result) ? result.failure : [];

const messagesOf = (input: string, options?: DecodeOptions): ReadonlyArray<string> => Array.map(issuesOf(decodeCodaResult(input, options)), format);

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

const pad = (value: string, length: number): string => String.padEnd(length, ' ')(value);

const sampleLines = (): Array<string> => Array.fromIterable(String.split('\n')(String.trimEnd(fixture('sample.coda'))));

const replaceAt = (line: string, start: number, value: string): string =>
  `${String.slice(0, start - 1)(line)}${value}${String.slice(start - 1 + value.length)(line)}`;

const parseLines = (lines: ReadonlyArray<string>, options?: DecodeOptions) => decodeCodaResult(Array.join(lines, '\n'), options);

const documentsOf = (lines: ReadonlyArray<string>, options?: DecodeOptions) => success(parseLines(lines, options));

const hasMessage = (input: string, text: string, options?: DecodeOptions): boolean =>
  Array.some(messagesOf(input, options), message => String.includes(text)(message));

const hasLineMessage = (lines: ReadonlyArray<string>, text: string, options?: DecodeOptions): boolean =>
  Array.some(Array.map(issuesOf(parseLines(lines, options)), format), message => String.includes(text)(message));

describe('decodeCodaResult', () => {
  it('decodes every record type of a complete CODA statement', () => {
    const document = documentsOf(sampleLines())[0]!;

    expect(document.header).toMatchObject({
      creationDate: '2026-11-03',
      bankIdentification: '000',
      applicationCode: '05',
      duplicate: false,
      fileReference: 'CODA202611',
      addressee: 'ACME CORPORATION',
      bic: 'GEBABEBB',
      companyId: '01234567890',
      separateApplicationCode: '00000',
      version: 2,
    });

    expect(document.oldBalance).toMatchObject({
      statementNumber: '001',
      account: { structure: 2, number: 'BE68539007547034', currency: 'EUR' },
      balance: { sign: 'credit', amount: 12_345.678 },
      date: '2026-10-31',
      accountHolderName: 'ACME CORPORATION',
      accountDescription: 'CURRENT ACCOUNT',
    });

    expect(document.movements).toHaveLength(2);

    expect(document.movements[0]).toMatchObject({
      sequenceNumber: 1,
      detailNumber: 0,
      bankReference: 'BANKREF000000000001',
      sign: 'debit',
      amount: 1250.5,
      valueDate: '2026-11-02',
      transactionCode: '00101001',
      communication: {
        type: 'structured',
        format: '101',
        text: '123456789002',
        parsed: { _tag: 'structuredCommunication', reference: '123456789002', valid: true },
      },
      entryDate: '2026-11-02',
      statementNumber: '001',
      globalisationCode: null,
      customerReference: 'CUST-REF-42',
      counterpartyBic: 'GEBABEBB',
      rTransactionType: null,
      categoryPurpose: 'SALA',
      purpose: 'SALA',
      counterpartyAccount: 'BE71096123456769',
      counterpartyName: 'ACME BVBA',
    });

    expect(document.movements[0]?.information).toHaveLength(1);
    expect(document.movements[0]?.information[0]?.communication).toEqual({
      type: 'unstructured',
      format: null,
      text: 'Beneficiary: ACME BVBA Reference INV-2026-001',
      parsed: null,
    });

    expect(document.movements[1]).toMatchObject({
      sequenceNumber: 2,
      sign: 'credit',
      amount: 250,
      communication: { type: 'unstructured', format: null, text: 'Payment received from client with thanks', parsed: null },
    });

    expect(document.newBalance).toMatchObject({
      statementNumber: '001',
      account: { structure: 2, number: 'BE68539007547034', currency: 'EUR' },
      balance: { sign: 'credit', amount: 11_345.178 },
      date: '2026-11-03',
    });

    expect(document.freeCommunications).toEqual([{ sequenceNumber: 1, text: 'Thank you for banking with us. This is a synthetic fixture.' }]);

    expect(document.trailer).toEqual({ lineNumber: 13, recordCount: 9, debitTotal: 1250.5, creditTotal: 250, multipleFileCode: 2 });
  });

  it('accepts an empty statement with records 0, 1 and 9', () => {
    const document = success(decodeCodaResult(fixture('empty.coda')))[0]!;

    expect(document.header).not.toBeNull();
    expect(document.oldBalance).not.toBeNull();
    expect(document.movements).toEqual([]);
    expect(document.newBalance).toBeNull();
    expect(document.freeCommunications).toEqual([]);
    expect(document.trailer).toMatchObject({ recordCount: 1, debitTotal: 0, creditTotal: 0 });
  });

  it('parses several statements stored in one physical file', () => {
    const first = sampleLines();
    first[12] = `${String.slice(0, 127)(first[12]!)}1`;
    const second = sampleLines();
    const input = Array.join([...first, ...second], '\n');

    const documents = success(decodeCodaResult(input));

    expect(documents).toHaveLength(2);
    expect(documents[0]!.movements).toHaveLength(2);
    expect(documents[0]!.trailer?.multipleFileCode).toBe(1);
    expect(documents[1]!.movements).toHaveLength(2);
    expect(documents[1]!.trailer?.lineNumber).toBe(26);
    expect(documents[1]!.trailer?.multipleFileCode).toBe(2);
  });

  it('decodes a structured communication split across records 2.1, 2.2 and 2.3', () => {
    const communication = success(decodeCodaResult(fixture('structured-127.coda')))[0]!.movements[0]!.communication;

    expect(communication.text).toHaveLength(146);
    expect(communication.parsed).toEqual({
      _tag: 'sepaDirectDebit',
      settlementDate: '2026-11-03',
      directDebitType: 2,
      scheme: 1,
      paymentStatus: 0,
      creditorId: 'BE91ZZZ0123456789',
      mandateReference: 'MANDATE-42',
      communication: 'INVOICE 2026-001',
      rTransactionType: '0',
      reason: 'CO01',
    });
  });

  it('expands two-digit years with the configured base year', () => {
    const document = success(decodeCodaResult(fixture('sample.coda'), { yearBase: 1900 }))[0]!;

    expect(document.header?.creationDate).toBe('1926-11-03');
    expect(document.oldBalance?.date).toBe('1926-10-31');

    const structured = success(decodeCodaResult(fixture('structured-127.coda'), { yearBase: 1900 }));
    expect(structured[0]!.movements[0]!.communication.parsed).toMatchObject({ settlementDate: '1926-11-03' });
  });

  it('rejects years outside the supported date range', () => {
    expect(hasMessage(fixture('sample.coda'), 'is not a valid DDMMYY date', { yearBase: 300_000 })).toBe(true);
  });

  it('collects every record-level issue instead of stopping at the first', () => {
    const messages = messagesOf(fixture('errors.coda'));

    expect(messages).toHaveLength(6);
    expect(Array.some(messages, message => String.includes('is not a valid DDMMYY date')(message))).toBe(true);
    expect(Array.some(messages, message => String.includes('must be "0" (credit) or "1" (debit)')(message))).toBe(true);
    expect(Array.some(messages, message => String.includes('expected 128 characters')(message))).toBe(true);
    expect(Array.some(messages, message => String.includes('unknown record type')(message))).toBe(true);
    expect(Array.some(messages, message => String.includes('no movement record 2.1')(message))).toBe(true);
    expect(Array.some(messages, message => String.includes('trailer reports')(message))).toBe(true);

    for (const message of messages) {
      expect(message.length).toBeGreaterThan(0);
    }
  });

  it.effect('reports one issue by default and every issue with errors: all', () =>
    Effect.gen(function* () {
      const first = yield* Schema.decodeEffect(CodaDocumentsFromString())(fixture('errors.coda')).pipe(Effect.flip);
      expect(isSchemaError(first)).toBe(true);
      expect(first.message).toContain('is not a valid DDMMYY date');
      expect(first.message).not.toContain('unknown record type');

      const all = yield* Schema.decodeEffect(CodaDocumentsFromString())(fixture('errors.coda'), { errors: 'all' }).pipe(Effect.flip);
      expect(isSchemaError(all)).toBe(true);
      expect(all.message).toContain('is not a valid DDMMYY date');
      expect(all.message).toContain('unknown record type');
    })
  );

  it('reports missing required records', () => {
    const headerOnly = sampleLines()[0]!;
    const messages = messagesOf(headerOnly);

    expect(Array.filter(messages, message => String.includes('Missing required')(message))).toHaveLength(2);
  });

  it('reports trailer totals that do not match the detail-0000 movements', () => {
    const lines = sampleLines();
    const trailer = lines[12]!;
    lines[12] = `${String.slice(0, 22)(trailer)}000000000000001${String.slice(37)(trailer)}`;

    expect(hasLineMessage(lines, 'trailer debit total is 0.001')).toBe(true);
  });

  it('does not compare trailer totals when a movement was dropped', () => {
    const lines = sampleLines();
    lines[2] = replaceAt(lines[2]!, 3, '00X1');

    expect(hasLineMessage(lines, 'must contain digits only')).toBe(true);
    expect(hasLineMessage(lines, 'trailer debit total')).toBe(false);

    const truncated = sampleLines();
    truncated[2] = String.slice(0, 127)(truncated[2]!);

    expect(hasLineMessage(truncated, 'expected 128 characters')).toBe(true);
    expect(hasLineMessage(truncated, 'trailer debit total')).toBe(false);
  });

  it('validates the multiple file marker between statements', () => {
    const lines = sampleLines();
    lines[12] = `${String.slice(0, 127)(lines[12]!)}1`;

    expect(hasLineMessage(lines, 'another file follows')).toBe(true);

    const extra = [...sampleLines(), ...String.split('\n')(String.trimEnd(fixture('empty.coda')))];
    expect(hasLineMessage(extra, 'last file')).toBe(true);
  });

  it('collects per-field issues from structured communications', () => {
    const input = String.replace('123456789002', '123456789003')(fixture('sample.coda'));
    const messages = messagesOf(input);

    expect(Array.filter(messages, message => String.includes('structured communication')(message))).toHaveLength(1);
    expect(hasMessage(input, 'field "reference" must be a valid structured communication (check digits do not match)')).toBe(true);
  });
});

describe('sample fixtures', () => {
  // The upstream sample files are anonymised: structured-communication check digits, account numbers and trailer totals were altered, so strict
  // validation rejects them. These expectations pin the exact reasons instead of silently accepting malformed statements.
  const rejectedSamples: ReadonlyArray<readonly [name: string, messages: ReadonlyArray<string>]> = [
    [
      'sample1.cod',
      [
        'Line 3 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "000003505158".',
        'Line 8 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "000003515846".',
        'Line 13 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "000003154982".',
        'Line 18 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "000002133131".',
      ],
    ],
    ['sample2.cod', ['Line 18 (record 9): trailer says another file follows, but no further statement was found.']],
    [
      'sample3.cod',
      [
        'Line 2 (record 1): field "account number" must be a 12-digit Belgian account number, got "732XXXXXXXXX".',
        'Line 8 (record 9): trailer reports 16 countable record(s), but the file contains 6.',
        'Line 8 (record 9): trailer debit total is 859.090, but detail-0000 movements sum to 812.690.',
        'Line 8 (record 9): trailer credit total is 163.350, but detail-0000 movements sum to 0.000.',
      ],
    ],
    [
      'sample4.cod',
      [
        'Line 2 (record 1): field "account number" must be a 12-digit Belgian account number, got "732XXXXXXXXX".',
        'Line 8 (record 3.1): field "communication type" must be "0" (unstructured) or "1" (structured), got "E".',
        'Line 9 (record 3.1): field "communication type" must be "0" (unstructured) or "1" (structured), got " ".',
        'Line 11 (record 9): trailer reports 16 countable record(s), but the file contains 9.',
        'Line 11 (record 9): trailer debit total is 859.090, but detail-0000 movements sum to 0.000.',
        'Line 11 (record 9): trailer credit total is 163.350, but detail-0000 movements sum to 17233.540.',
      ],
    ],
    [
      'sample5.cod',
      [
        'Line 16 (record 9): trailer reports 15 countable record(s), but the file contains 14.',
        'Line 16 (record 9): trailer debit total is 16837.520, but detail-0000 movements sum to 0.000.',
        'Line 16 (record 9): trailer credit total is 3967.220, but detail-0000 movements sum to 6303.460.',
        'Line 9 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "112455446812".',
      ],
    ],
    [
      'sample6.cod',
      [
        'Line 17 (record 9): trailer reports 15 countable record(s), but the file contains 14.',
        'Line 17 (record 9): trailer debit total is 16837.520, but detail-0000 movements sum to 767.823.',
        'Line 17 (record 9): trailer credit total is 3967.220, but detail-0000 movements sum to 4535.640.',
        'Line 9 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "112455446812".',
      ],
    ],
    [
      'sample7.cod',
      [
        'Line 22 (record 9): trailer reports 22 countable record(s), but the file contains 20.',
        'Line 22 (record 9): trailer debit total is 0.000, but detail-0000 movements sum to 75.000.',
        'Line 22 (record 9): trailer credit total is 80.000, but detail-0000 movements sum to 0.000.',
        'Line 6 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "000003515846".',
        'Line 11 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "000003154982".',
        'Line 16 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "000002133131".',
      ],
    ],
    ['sample8.cod', ['Line 8 (record 9): trailer says another file follows, but no further statement was found.']],
    [
      'sample9.cod',
      [
        'Line 9 (record 9): trailer reports 22 countable record(s), but the file contains 7.',
        'Line 9 (record 9): trailer credit total is 80.000, but detail-0000 movements sum to 5.000.',
        'Line 3 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "000003505158".',
      ],
    ],
  ];

  it.for(Array.map(rejectedSamples, ([name, messages]) => ({ name, messages })))('rejects $name', ({ name, messages }) => {
    expect(messagesOf(fixture(name))).toEqual(messages);
  });

  it('decodes a statement with grouped detail movements', () => {
    const document = success(decodeCodaResult(fixture('sample10.cod')))[0]!;

    expect(document.header?.creationDate).toBe('2024-06-06');
    expect(document.oldBalance?.balance).toEqual({ sign: 'credit', amount: 100 });
    expect(document.newBalance?.balance).toEqual({ sign: 'credit', amount: 1100 });
    expect(Array.map(document.movements, movement => [movement.sequenceNumber, movement.detailNumber])).toEqual([
      [1, 0],
      [1, 1],
      [1, 3],
    ]);

    expect(document.movements[1]?.communication).toMatchObject({
      type: 'structured',
      format: '127',
      parsed: { _tag: 'sepaDirectDebit', creditorId: 'BBE2ZZZ3215646432', communication: '243690000141' },
    });
    expect(document.movements[1]?.counterpartyName).toBe('KLANT1 MET NAAM1');
    expect(document.movements[1]?.information).toHaveLength(1);
    expect(document.movements[2]?.communication.parsed).toMatchObject({ _tag: 'sepaDirectDebit', creditorId: 'BE25ZZZ548413215' });
    expect(document.trailer).toMatchObject({ recordCount: 14, creditTotal: 1000, multipleFileCode: 2 });
  });

  it('decodes a statement without detail movement records', () => {
    const document = success(decodeCodaResult(fixture('sample11.cod')))[0]!;

    expect(document.movements).toHaveLength(1);
    expect(document.movements[0]).toMatchObject({
      sequenceNumber: 1,
      detailNumber: 0,
      sign: 'credit',
      amount: 1000,
      customerReference: 'REF-RECUR-06-05',
      communication: { type: 'unstructured', text: '' },
    });
    expect(document.trailer).toMatchObject({ recordCount: 4, creditTotal: 1000, multipleFileCode: 2 });
  });
});

describe('record validation', () => {
  const belgian = `539007547034 EUR BE   ${String.repeat(15)(' ')}`;
  const foreign = `${pad('GB33BUKB20201555555555', 34)}GBP`;

  it.for([
    { structure: '0', field: belgian, number: '539007547034', currency: 'EUR' },
    { structure: '1', field: foreign, number: 'GB33BUKB20201555555555', currency: 'GBP' },
    { structure: '3', field: foreign, number: 'GB33BUKB20201555555555', currency: 'GBP' },
  ])('parses account structure $structure', ({ structure, field, number, currency }) => {
    const lines = sampleLines();
    lines[1] = replaceAt(lines[1]!, 2, structure);
    lines[1] = replaceAt(lines[1]!, 6, field);
    lines[9] = replaceAt(lines[9]!, 5, field);

    const documents = documentsOf(lines);
    const account = { structure: Option.getOrThrow(Number.parse(structure)), number, currency };
    expect(documents[0]!.oldBalance?.account).toEqual(account);
    expect(documents[0]!.newBalance?.account).toEqual(account);
  });

  it('reports invalid account structure, currency and number', () => {
    const structure = sampleLines();
    structure[1] = replaceAt(structure[1]!, 2, '9');
    expect(hasLineMessage(structure, 'field "account structure" must be 0, 1, 2 or 3')).toBe(true);

    const currency = Array.map(sampleLines(), (line, index) => (index === 1 || index === 9 ? String.replace('EUR', 'EU1')(line) : line));
    expect(hasLineMessage(currency, 'field "currency" must be a 3-letter ISO currency code')).toBe(true);

    const empty = sampleLines();
    empty[1] = replaceAt(empty[1]!, 2, '0');
    empty[1] = replaceAt(empty[1]!, 6, String.repeat(37)(' '));
    empty[9] = replaceAt(empty[9]!, 5, String.repeat(37)(' '));
    const accountNumberMessages = Array.filter(Array.map(issuesOf(parseLines(empty)), format), message =>
      String.includes('field "account number" is empty')(message)
    );
    expect(accountNumberMessages).toHaveLength(2);
  });

  it.for([
    {
      field: 'movement amount',
      mutate: (lines: Array<string>) => {
        lines[2] = replaceAt(lines[2]!, 33, 'ABC000000000000');
      },
      message: 'must be 15 digits',
    },
    {
      field: 'movement sign',
      mutate: (lines: Array<string>) => {
        lines[2] = replaceAt(lines[2]!, 32, 'X');
      },
      message: 'must be "0" (credit) or "1" (debit)',
    },
    {
      field: 'old balance date',
      mutate: (lines: Array<string>) => {
        lines[1] = replaceAt(lines[1]!, 59, '31AB26');
      },
      message: 'must be a DDMMYY date',
    },
    {
      field: 'movement sequence number',
      mutate: (lines: Array<string>) => {
        lines[2] = replaceAt(lines[2]!, 3, '00X1');
      },
      message: 'must contain digits only',
    },
    {
      field: 'communication type',
      mutate: (lines: Array<string>) => {
        lines[2] = replaceAt(lines[2]!, 62, 'X');
      },
      message: 'must be "0" (unstructured) or "1" (structured)',
    },
    {
      field: 'communication format',
      mutate: (lines: Array<string>) => {
        lines[2] = replaceAt(lines[2]!, 62, '1');
        lines[2] = replaceAt(lines[2]!, 63, '1X1');
      },
      message: 'must be a 3-digit code',
    },
    {
      field: 'globalisation code',
      mutate: (lines: Array<string>) => {
        lines[2] = replaceAt(lines[2]!, 125, 'X');
      },
      message: 'must contain digits only',
    },
    {
      field: 'information sequence number',
      mutate: (lines: Array<string>) => {
        lines[3] = replaceAt(lines[3]!, 3, '00X1');
      },
      message: 'must contain digits only',
    },
    {
      field: 'free communication sequence number',
      mutate: (lines: Array<string>) => {
        lines[10] = replaceAt(lines[10]!, 3, '00X1');
      },
      message: 'must contain digits only',
    },
    {
      field: 'free communication detail number',
      mutate: (lines: Array<string>) => {
        lines[10] = replaceAt(lines[10]!, 7, '00X1');
      },
      message: 'must contain digits only',
    },
    {
      field: 'header creation date',
      mutate: (lines: Array<string>) => {
        lines[0] = replaceAt(lines[0]!, 6, '31AB26');
      },
      message: 'must be a DDMMYY date',
    },
    {
      field: 'header version',
      mutate: (lines: Array<string>) => {
        lines[0] = replaceAt(lines[0]!, 128, 'X');
      },
      message: 'must contain digits only',
    },
    {
      field: 'old balance sign',
      mutate: (lines: Array<string>) => {
        lines[1] = replaceAt(lines[1]!, 43, 'X');
      },
      message: 'must be "0" (credit) or "1" (debit)',
    },
    {
      field: 'old balance amount',
      mutate: (lines: Array<string>) => {
        lines[1] = replaceAt(lines[1]!, 44, 'ABC000000000000');
      },
      message: 'must be 15 digits',
    },
    {
      field: 'new balance sign',
      mutate: (lines: Array<string>) => {
        lines[9] = replaceAt(lines[9]!, 42, 'X');
      },
      message: 'must be "0" (credit) or "1" (debit)',
    },
    {
      field: 'new balance amount',
      mutate: (lines: Array<string>) => {
        lines[9] = replaceAt(lines[9]!, 43, 'ABC000000000000');
      },
      message: 'must be 15 digits',
    },
    {
      field: 'new balance date',
      mutate: (lines: Array<string>) => {
        lines[9] = replaceAt(lines[9]!, 58, '31AB26');
      },
      message: 'must be a DDMMYY date',
    },
    {
      field: 'movement entry date',
      mutate: (lines: Array<string>) => {
        lines[2] = replaceAt(lines[2]!, 116, '31AB26');
      },
      message: 'must be a DDMMYY date',
    },
    {
      field: 'trailer record count',
      mutate: (lines: Array<string>) => {
        lines[12] = replaceAt(lines[12]!, 17, 'XXXXXX');
      },
      message: 'must contain digits only',
    },
    {
      field: 'trailer debit total',
      mutate: (lines: Array<string>) => {
        lines[12] = replaceAt(lines[12]!, 23, 'ABC000000000000');
      },
      message: 'must be 15 digits',
    },
    {
      field: 'trailer credit total',
      mutate: (lines: Array<string>) => {
        lines[12] = replaceAt(lines[12]!, 38, 'ABC000000000000');
      },
      message: 'must be 15 digits',
    },
    {
      field: 'trailer multiple file code',
      mutate: (lines: Array<string>) => {
        lines[12] = replaceAt(lines[12]!, 128, 'X');
      },
      message: 'must contain digits only',
    },
  ])('reports a malformed $field', ({ mutate, message }) => {
    const lines = sampleLines();
    mutate(lines);
    expect(hasLineMessage(lines, message)).toBe(true);
  });

  it('accepts an unknown value date and rejects an invalid one', () => {
    const unknownDate = sampleLines();
    unknownDate[2] = replaceAt(unknownDate[2]!, 48, '000000');
    expect(documentsOf(unknownDate)[0]!.movements[0]!.valueDate).toBeNull();

    const invalidDate = sampleLines();
    invalidDate[2] = replaceAt(invalidDate[2]!, 48, '999999');
    expect(hasLineMessage(invalidDate, 'is not a valid DDMMYY date')).toBe(true);
  });

  it('reports duplicate and out-of-order records', () => {
    const duplicateHeader = sampleLines();
    duplicateHeader.splice(1, 0, duplicateHeader[0]!);
    expect(hasLineMessage(duplicateHeader, 'duplicate header record 0')).toBe(true);

    const headerNotFirst = sampleLines();
    const [header] = headerNotFirst.splice(0, 1);
    headerNotFirst.splice(1, 0, header!);
    expect(hasLineMessage(headerNotFirst, 'header record 0 must be the first')).toBe(true);

    const duplicateOldBalance = sampleLines();
    duplicateOldBalance.splice(2, 0, duplicateOldBalance[1]!);
    expect(hasLineMessage(duplicateOldBalance, 'duplicate old balance record 1')).toBe(true);

    const duplicateNewBalance = sampleLines();
    duplicateNewBalance.splice(10, 0, duplicateNewBalance[9]!);
    expect(hasLineMessage(duplicateNewBalance, 'duplicate new balance record 8')).toBe(true);

    const movementFirst = sampleLines();
    const [movement] = movementFirst.splice(2, 1);
    movementFirst.splice(1, 0, movement!);
    expect(hasLineMessage(movementFirst, 'must follow the old balance record 1')).toBe(true);

    const freeFirst = sampleLines();
    const [freeCommunication] = freeFirst.splice(10, 1);
    freeFirst.splice(9, 0, freeCommunication!);
    expect(hasLineMessage(freeFirst, 'must follow the new balance record 8')).toBe(true);

    const newBalanceFirst = sampleLines();
    const [newBalance] = newBalanceFirst.splice(9, 1);
    newBalanceFirst.splice(1, 0, newBalance!);
    expect(hasLineMessage(newBalanceFirst, 'new balance record 8 must follow the old balance record 1')).toBe(true);

    const missingNewBalance = sampleLines();
    missingNewBalance.splice(9, 1);
    expect(hasLineMessage(missingNewBalance, 'Missing required new balance record 8')).toBe(true);

    const movementAfterNewBalance = sampleLines();
    const [lateMovement] = movementAfterNewBalance.splice(2, 1);
    movementAfterNewBalance.splice(9, 0, lateMovement!);
    expect(hasLineMessage(movementAfterNewBalance, 'must precede the new balance record 8')).toBe(true);
  });

  it('reports trailer credit mismatches and invalid multiple file codes', () => {
    const credit = sampleLines();
    credit[12] = replaceAt(credit[12]!, 38, '000000000000001');
    expect(hasLineMessage(credit, 'trailer credit total')).toBe(true);

    const code = sampleLines();
    code[12] = replaceAt(code[12]!, 128, '3');
    expect(hasLineMessage(code, 'field "multiple file code" must be 1 or 2')).toBe(true);

    const invalidCount = sampleLines();
    invalidCount[12] = replaceAt(invalidCount[12]!, 17, 'XXXXXX');
    expect(hasLineMessage(invalidCount, 'field "record count" must contain digits only')).toBe(true);
  });

  it('can skip trailer record 9 validation', () => {
    const totals = sampleLines();
    totals[12] = replaceAt(totals[12]!, 38, '000000000000001');
    expect(hasLineMessage(totals, 'trailer credit total')).toBe(true);
    expect(documentsOf(totals, { validateTrailer: false })[0]!.trailer?.creditTotal).toBe(0.001);

    const count = sampleLines();
    count[12] = replaceAt(count[12]!, 17, '000010');
    expect(hasLineMessage(count, 'trailer reports')).toBe(true);
    expect(documentsOf(count, { validateTrailer: false })[0]!.trailer?.recordCount).toBe(10);

    const code = sampleLines();
    code[12] = replaceAt(code[12]!, 128, '3');
    expect(hasLineMessage(code, 'multiple file code')).toBe(true);
    expect(documentsOf(code, { validateTrailer: false })[0]!.trailer?.multipleFileCode).toBe(3);

    const marker = sampleLines();
    marker[12] = `${String.slice(0, 127)(marker[12]!)}1`;
    expect(hasLineMessage(marker, 'another file follows')).toBe(true);
    expect(documentsOf(marker, { validateTrailer: false })).toHaveLength(1);
  });

  it('handles empty input, BOM and CRLF line endings', () => {
    const messages = messagesOf('');
    expect(Array.filter(messages, message => String.includes('Missing required')(message))).toHaveLength(3);

    expect(hasLineMessage(['', sampleLines()[0]!], 'record unknown')).toBe(true);

    const crlf = success(decodeCodaResult(`\uFEFF${String.replaceAll('\n', '\r\n')(fixture('sample.coda'))}`));
    expect(crlf).toHaveLength(1);
  });

  it('reports orphan information records and unknown article codes', () => {
    const orphan = sampleLines();
    orphan.splice(5, 1);
    expect(hasLineMessage(orphan, 'no information record 3.1')).toBe(true);

    const badInfoSequence = sampleLines();
    badInfoSequence[5] = replaceAt(badInfoSequence[5]!, 3, '00X1');
    expect(hasLineMessage(badInfoSequence, 'must contain digits only')).toBe(true);

    const badInfoCommunication = sampleLines();
    badInfoCommunication[5] = replaceAt(badInfoCommunication[5]!, 40, 'X');
    expect(hasLineMessage(badInfoCommunication, 'must be "0" (unstructured) or "1" (structured)')).toBe(true);

    const unknownInfo = sampleLines();
    unknownInfo[5] = replaceAt(unknownInfo[5]!, 2, '9');
    expect(hasLineMessage(unknownInfo, 'unknown article code')).toBe(true);
    expect(hasLineMessage(unknownInfo, 'no information record 3.1')).toBe(true);

    const unknownMovement = sampleLines();
    unknownMovement[2] = replaceAt(unknownMovement[2]!, 2, '9');
    expect(hasLineMessage(unknownMovement, 'unknown article code')).toBe(true);
  });

  it('continues the information record identified by sequence and detail number', () => {
    const lines = sampleLines();
    lines.splice(6, 0, replaceAt(lines[5]!, 7, '0001'));
    lines[13] = replaceAt(lines[13]!, 17, '000010');

    const information = documentsOf(lines)[0]!.movements[0]!.information;

    expect(information).toHaveLength(2);
    expect(information[0]?.communication.text).toContain('Reference INV-2026-001');
    expect(information[1]?.communication.text).not.toContain('Reference INV-2026-001');
  });
});

describe('decodeStructuredCommunication', () => {
  it('decodes OGM and ISO 11649 references and checks their validation digits', () => {
    const ogm = success(decodeStructuredCommunication('101', '123456789002'));
    expect(ogm).toEqual({ _tag: 'structuredCommunication', reference: '123456789002', valid: true });

    const invalid = failure(decodeStructuredCommunication('101', '123456789003'));
    expect(invalid).toEqual([
      { field: 'reference', value: '123456789003', expected: 'must be a valid structured communication (check digits do not match)' },
    ]);

    const creditor = success(decodeStructuredCommunication('100', 'RF18539007547034'));
    expect(creditor).toEqual({ _tag: 'creditorReference', reference: 'RF18539007547034', valid: true });

    const zeroBase = success(decodeStructuredCommunication('101', '000000000097'));
    expect(zeroBase).toMatchObject({ reference: '000000000097', valid: true });

    expect(success(decodeStructuredCommunication('103', '000000000123'))).toMatchObject({ _tag: 'referenceNumber' });
    expect(failure(decodeStructuredCommunication('103', ''))).toEqual([{ field: 'reference', value: '', expected: 'must be a 12-digit number' }]);

    expect(failure(decodeStructuredCommunication('100', 'BE68539007547034'))).toEqual([
      { field: 'reference', value: 'BE68539007547034', expected: 'must be a valid ISO 11649 creditor reference' },
    ]);
    expect(failure(decodeStructuredCommunication('101', '123'))).toEqual([
      { field: 'reference', value: '123', expected: 'must be a 12-digit structured communication' },
    ]);
  });

  it('decodes ATM/POS debit fields', () => {
    const payload = Array.join(
      [
        '6703230000002371',
        '1',
        '000123',
        '000001',
        '031126',
        '1430',
        '1',
        pad('TERMINAL NAME', 16),
        pad('BRUSSELS', 10),
        '000000001250500',
        '000100000000',
        'EUR',
        '00050',
        '03',
        '25000',
      ],
      ''
    );

    expect(payload).toHaveLength(108);
    expect(success(decodeStructuredCommunication('113', payload))).toEqual({
      _tag: 'atmPosDebit',
      pan: '6703230000002371',
      cardScheme: 1,
      terminalNumber: '000123',
      sequenceNumber: 1,
      date: '2026-11-03',
      time: '14:30',
      transactionType: 1,
      terminalName: 'TERMINAL NAME',
      terminalCity: 'BRUSSELS',
      originalAmount: 1250.5,
      rate: 1,
      currency: 'EUR',
      volume: 0.5,
      productCode: 3,
      unitPrice: 25,
    });
  });

  it('reports one issue per malformed field', () => {
    const payload = Array.join(
      [
        '6703230000002371',
        '1',
        '000123',
        '000001',
        '999999',
        '2561',
        '1',
        pad('TERMINAL NAME', 16),
        pad('BRUSSELS', 10),
        'ABC000000125050',
        '000100000000',
        'EU1',
        '00050',
        '03',
        '25000',
      ],
      ''
    );

    expect(payload).toHaveLength(108);
    expect(failure(decodeStructuredCommunication('113', payload))).toEqual([
      { field: 'date', value: '999999', expected: 'is not a valid DDMMYY date' },
      { field: 'time', value: '2561', expected: 'must be a valid HHMM time' },
      { field: 'originalAmount', value: 'ABC000000125050', expected: 'must contain digits only' },
      { field: 'currency', value: 'EU1', expected: 'must be a 3-letter ISO currency code' },
    ]);
  });

  it('validates minimum flags, country codes and optional dates', () => {
    const format106 = (minimum: string) => Array.join(['000000001000000', '000000002000000', '000100000000', minimum, '000000001000000'], '');

    expect(success(decodeStructuredCommunication('106', format106('1')))).toMatchObject({ _tag: 'calculation', minimum: true });
    expect(success(decodeStructuredCommunication('106', format106('2')))).toMatchObject({ _tag: 'calculation', minimum: false });
    expect(failure(decodeStructuredCommunication('106', format106('3')))).toEqual([
      { field: 'minimum', value: '3', expected: 'must be 1 (minimum applicable) or 2 (minimum not applicable)' },
    ]);

    const format105 = Array.join(['000000001000000', '000000002000000', '000100000000', 'EUR', pad('COMM', 12), 'U1', '000000001000000'], '');
    expect(failure(decodeStructuredCommunication('105', format105))).toEqual([
      { field: 'country', value: 'U1', expected: 'must be a 2-letter ISO country code' },
    ]);
    expect(success(decodeStructuredCommunication('105', String.replace('U1', 'US')(format105)))).toMatchObject({
      _tag: 'originalAmount',
      country: 'US',
    });

    const format123 = Array.join(['031126', '999999', '000000001000000', '000100000000', '0030', '1', pad('G-1', 13)], '');
    expect(success(decodeStructuredCommunication('123', format123))).toMatchObject({ _tag: 'feesAndCommissions', maturityDate: null });

    expect(failure(decodeStructuredCommunication('123', replaceAt(format123, 7, '12AB26')))).toEqual([
      { field: 'maturityDate', value: '12AB26', expected: 'must be a DDMMYY date' },
    ]);
  });

  it('reports non-numeric times', () => {
    const payload = Array.join(['1', '000123', '001', '000001', '031126', '14A0', '1', pad('TERMINAL', 26), pad('REF', 16)], '');

    expect(payload).toHaveLength(69);
    expect(failure(decodeStructuredCommunication('114', payload))).toEqual([{ field: 'time', value: '14A0', expected: 'must be a HHMM time' }]);
  });

  it('decodes SEPA direct debit fields', () => {
    const payload = Array.join(
      ['031126', '2', '1', '0', pad('BE91ZZZ0123456789', 35), pad('MANDATE-42', 35), pad('INVOICE 2026-001', 62), '0', 'CO01'],
      ''
    );

    expect(payload).toHaveLength(146);
    expect(success(decodeStructuredCommunication('127', payload))).toEqual({
      _tag: 'sepaDirectDebit',
      settlementDate: '2026-11-03',
      directDebitType: 2,
      scheme: 1,
      paymentStatus: 0,
      creditorId: 'BE91ZZZ0123456789',
      mandateReference: 'MANDATE-42',
      communication: 'INVOICE 2026-001',
      rTransactionType: '0',
      reason: 'CO01',
    });
  });

  it('keeps unknown formats as raw data', () => {
    expect(success(decodeStructuredCommunication('999', 'some future format'))).toEqual({
      _tag: 'unknownStructured',
      format: '999',
      raw: 'some future format',
    });
  });

  it.for([
    { format: '100', tag: 'creditorReference' },
    { format: '101', tag: 'structuredCommunication' },
    { format: '102', tag: 'reconstitutedStructuredCommunication' },
    { format: '103', tag: 'referenceNumber' },
    { format: '105', tag: 'originalAmount' },
    { format: '106', tag: 'calculation' },
    { format: '108', tag: 'closing' },
    { format: '111', tag: 'posGlobalisation' },
    { format: '113', tag: 'atmPosDebit' },
    { format: '114', tag: 'posCredit' },
    { format: '115', tag: 'terminalCashDeposit' },
    { format: '121', tag: 'commercialBill' },
    { format: '122', tag: 'billInterest' },
    { format: '123', tag: 'feesAndCommissions' },
    { format: '124', tag: 'creditCard' },
    { format: '125', tag: 'credit' },
    { format: '126', tag: 'termInvestment' },
    { format: '127', tag: 'sepaDirectDebit' },
  ])('returns $tag for format $format', ({ format, tag }) => {
    const payloads: Record<string, string> = { '100': 'RF18539007547034', '101': '123456789002', '102': '123456789002', '103': '000000000123' };

    expect(success(decodeStructuredCommunication(format, payloads[format] ?? ''))._tag).toBe(tag);
  });
});

describe('CodaDocumentsFromString', () => {
  it.effect('decodes CODA text into an array of statements', () =>
    Effect.gen(function* () {
      const documents = yield* Schema.decodeEffect(CodaDocumentsFromString())(fixture('sample.coda'));

      expect(documents).toHaveLength(1);
      expect(documents[0]!.header?.creationDate).toBe('2026-11-03');
      expect(documents[0]!.movements).toHaveLength(2);
    })
  );

  it.effect('maps parser failures to a schema issue', () =>
    Effect.gen(function* () {
      const error = yield* Schema.decodeEffect(CodaDocumentsFromString())('not a CODA file').pipe(Effect.flip);

      expect(isSchemaError(error)).toBe(true);
      expect(error.message).toContain('expected 128 characters');
    })
  );

  it.effect('forbids encoding documents back to text', () =>
    Effect.gen(function* () {
      const documents = yield* Schema.decodeEffect(CodaDocumentsFromString())(fixture('sample.coda'));
      const error = yield* Schema.encodeEffect(CodaDocumentsFromString())(documents).pipe(Effect.flip);

      expect(error.message).toContain('Encoding is not supported');
    })
  );
});

describe('field codecs', () => {
  it('encodes signs, account structures and minimum flags', () => {
    expect(success(encodeCodaSignDigit('credit'))).toBe('0');
    expect(success(encodeCodaSignDigit('debit'))).toBe('1');
    expect(success(encodeAccountStructure(2))).toBe('2');
    expect(success(encodeMinimumFlag(true))).toBe('1');
    expect(success(encodeMinimumFlag(false))).toBe('2');
  });

  it('forbids encoding times and dates', () => {
    expect(Result.isFailure(encodeTime('14:30'))).toBe(true);
    expect(Result.isFailure(encodeCodaDate('2026-11-03'))).toBe(true);
  });
});

describe('pipeable overloads', () => {
  it('accepts the data-last form of the field and parser helpers', () => {
    const line = '0000123456789012345';
    expect(at(0, 4)(line)).toBe(at(line, 0, 4));
    expect(text(0, 4)(line)).toBe(text(line, 0, 4));
    expect(parseCodaDate(2000)('031126')).toEqual(parseCodaDate('031126', 2000));
    expect(success(decodeField<typeof CodaSignDigit>('1')(CodaSignDigit))).toBe('debit');
    expect(success(decodeCodaResult({ yearBase: 2000 })(fixture('sample.coda')))).toHaveLength(1);
    expect(Result.isSuccess(decodeStructuredCommunication('999')('unknown payload'))).toBe(true);
  });
});
