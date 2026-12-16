import { describe, expect, it } from '@effect/vitest';
import * as Array from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as Function from 'effect/Function';
import * as Number from 'effect/Number';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';
import * as String from 'effect/String';
import { readFileSync } from 'node:fs';

import { CodaDocumentsFromString } from '#/index.ts';

import { AccountStructure, at, CodaDate, CodaSignDigit, decodeField, MinimumFlag, parseCodaDate, text, Time } from './fields.ts';
import { decodeCodaResult } from './parser.ts';
import { decodeStructuredCommunication } from './structured.ts';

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

describe('decodeCodaResult', () => {
  it.effect('decodes every record type of a complete CODA statement', () =>
    Effect.sync(() => {
      const document = success(
        decodeCodaResult(
          Array.join(
            Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))),
            '\n'
          )
        )
      )[0]!;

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
    })
  );

  // CODA §2 defines an empty file as records 0, 1 and 9; record 8 is mandatory only for files containing movements.
  it.effect('accepts an empty statement with records 0, 1 and 9', () =>
    Effect.sync(() => {
      const document = success(decodeCodaResult(readFileSync(new URL(`./fixtures/empty.coda`, import.meta.url), 'utf8')))[0]!;

      expect(document.header).not.toBeNull();
      expect(document.oldBalance).not.toBeNull();
      expect(document.movements).toEqual([]);
      expect(document.newBalance).toBeNull();
      expect(document.freeCommunications).toEqual([]);
      expect(document.trailer).toMatchObject({ recordCount: 1, debitTotal: 0, creditTotal: 0 });
    })
  );

  it.effect('parses several statements stored in one physical file', () =>
    Effect.sync(() => {
      const first = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      first[12] = `${String.slice(0, 127)(first[12]!)}1`;
      const second = Array.map(
        Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))),
        line =>
          String.startsWith('1')(line)
            ? `${String.slice(0, 125)(line)}002${String.slice(128)(line)}`
            : String.startsWith('8')(line)
              ? `${String.slice(0, 1)(line)}002${String.slice(4)(line)}`
              : String.startsWith('21')(line)
                ? `${String.slice(0, 121)(line)}002${String.slice(124)(line)}`
                : line
      );
      const input = Array.join([...first, ...second], '\n');

      const documents = success(decodeCodaResult(input));

      expect(documents).toHaveLength(2);
      expect(documents[0]!.movements).toHaveLength(2);
      expect(documents[0]!.trailer?.multipleFileCode).toBe(1);
      expect(documents[1]!.movements).toHaveLength(2);
      expect(documents[1]!.trailer?.lineNumber).toBe(26);
      expect(documents[1]!.trailer?.multipleFileCode).toBe(2);
    })
  );

  it.effect('decodes a structured communication split across records 2.1, 2.2 and 2.3', () =>
    Effect.sync(() => {
      const communication = success(decodeCodaResult(readFileSync(new URL(`./fixtures/structured-127.coda`, import.meta.url), 'utf8')))[0]!
        .movements[0]!.communication;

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
    })
  );

  it.effect('expands two-digit years with the configured base year', () =>
    Effect.sync(() => {
      const document = success(decodeCodaResult(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'), { yearBase: 1900 }))[0]!;

      expect(document.header?.creationDate).toBe('1926-11-03');
      expect(document.oldBalance?.date).toBe('1926-10-31');

      const structured = success(
        decodeCodaResult(readFileSync(new URL(`./fixtures/structured-127.coda`, import.meta.url), 'utf8'), { yearBase: 1900 })
      );
      expect(structured[0]!.movements[0]!.communication.parsed).toMatchObject({ settlementDate: '1926-11-03' });
    })
  );

  it.effect('rejects years outside the supported date range', () =>
    Effect.sync(() => {
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'), { yearBase: 300_000 }),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('is not a valid DDMMYY date')(message)
        )
      ).toBe(true);
    })
  );

  it.effect('collects every record-level issue instead of stopping at the first', () =>
    Effect.sync(() => {
      const messages = Function.pipe(
        decodeCodaResult(readFileSync(new URL(`./fixtures/errors.coda`, import.meta.url), 'utf8')),
        Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
      );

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
    })
  );

  it.effect('reports one issue by default and every issue with errors: all', () =>
    Effect.gen(function* () {
      const first = yield* Schema.decodeEffect(CodaDocumentsFromString())(
        readFileSync(new URL(`./fixtures/errors.coda`, import.meta.url), 'utf8')
      ).pipe(Effect.flip);
      expect(isSchemaError(first)).toBe(true);
      expect(first.message).toContain('is not a valid DDMMYY date');
      expect(first.message).not.toContain('unknown record type');

      const all = yield* Schema.decodeEffect(CodaDocumentsFromString())(readFileSync(new URL(`./fixtures/errors.coda`, import.meta.url), 'utf8'), {
        errors: 'all',
      }).pipe(Effect.flip);
      expect(isSchemaError(all)).toBe(true);
      expect(all.message).toContain('is not a valid DDMMYY date');
      expect(all.message).toContain('unknown record type');
    })
  );

  it.effect('reports missing required records', () =>
    Effect.sync(() => {
      const headerOnly = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      )[0]!;
      const messages = Function.pipe(
        decodeCodaResult(headerOnly),
        Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
      );

      expect(Array.filter(messages, message => String.includes('Missing required')(message))).toHaveLength(2);
    })
  );

  it.effect('reports trailer totals that do not match the detail-0000 movements', () =>
    Effect.sync(() => {
      const lines = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      const trailer = lines[12]!;
      lines[12] = `${String.slice(0, 22)(trailer)}000000000000001${String.slice(37)(trailer)}`;

      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(lines, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('trailer debit total is 0.001')(message)
        )
      ).toBe(true);
    })
  );

  it.effect('does not compare trailer totals when a movement was dropped', () =>
    Effect.sync(() => {
      const lines = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      lines[2] = `${String.slice(0, 2)(lines[2]!)}00X1${String.slice(2 + '00X1'.length)(lines[2]!)}`;

      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(lines, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('must contain digits only')(message)
        )
      ).toBe(true);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(lines, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('trailer debit total')(message)
        )
      ).toBe(false);

      const truncated = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      truncated[2] = String.slice(0, 127)(truncated[2]!);

      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(truncated, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('expected 128 characters')(message)
        )
      ).toBe(true);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(truncated, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('trailer debit total')(message)
        )
      ).toBe(false);
    })
  );

  it.effect('validates the multiple file marker between statements', () =>
    Effect.sync(() => {
      const lines = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      lines[12] = `${String.slice(0, 127)(lines[12]!)}1`;

      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(lines, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('another file follows')(message)
        )
      ).toBe(true);

      const extra = [
        ...Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))),
        ...String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/empty.coda`, import.meta.url), 'utf8'))),
      ];
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(extra, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('last file')(message)
        )
      ).toBe(true);
    })
  );

  it.effect('collects per-field issues from structured communications', () =>
    Effect.sync(() => {
      const input = String.replace('123456789002', '123456789003')(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'));
      const messages = Function.pipe(decodeCodaResult(input), Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) }));

      expect(Array.filter(messages, message => String.includes('structured communication')(message))).toHaveLength(1);
      expect(
        Array.some(
          Function.pipe(decodeCodaResult(input), Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })),
          message => String.includes('field "reference" must be a valid structured communication (check digits do not match)')(message)
        )
      ).toBe(true);
    })
  );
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
    [
      'sample2.cod',
      [
        'Line 17 (record 8): field "account number" is "BE82363072326068", but the old balance record specifies "BE62354872126588".',
        'Line 17 (record 8): new balance is 23154.685, but old balance plus detail-0000 movements equals 25836.320.',
      ],
    ],
    [
      'sample3.cod',
      [
        'Line 2 (record 1): field "account number" must be a 12-digit Belgian account number, got "732XXXXXXXXX".',
        'Line 4 (record 2.3): record 2.3 for movement with sequence number 1 and detail number 0 must follow record 2.2.',
        'Line 7 (record 8): field "account number" is "732038134791", but the old balance record specifies "732XXXXXXXXX".',
        'Line 8 (record 9): trailer reports 16 countable record(s), but the file contains 6.',
        'Line 8 (record 9): trailer debit total is 859.090, but detail-0000 movements sum to 812.690.',
        'Line 8 (record 9): trailer credit total is 163.350, but detail-0000 movements sum to 0.000.',
        'Line 7 (record 8): new balance is 99999.990, but old balance plus detail-0000 movements equals 99187.300.',
      ],
    ],
    [
      'sample4.cod',
      [
        'Line 2 (record 1): field "account number" must be a 12-digit Belgian account number, got "732XXXXXXXXX".',
        'Line 8 (record 3.1): field "communication type" must be "0" (unstructured) or "1" (structured), got "E".',
        'Line 9 (record 3.1): field "communication type" must be "0" (unstructured) or "1" (structured), got " ".',
        'Line 10 (record 8): field "account number" is "732038134791", but the old balance record specifies "732XXXXXXXXX".',
        'Line 11 (record 9): trailer reports 16 countable record(s), but the file contains 9.',
        'Line 11 (record 9): trailer debit total is 859.090, but detail-0000 movements sum to 0.000.',
        'Line 11 (record 9): trailer credit total is 163.350, but detail-0000 movements sum to 17233.540.',
        'Line 3 (record 2.1): field "statement number" is "101", but the new balance record 8 specifies "103".',
        'Line 10 (record 8): new balance is 99999.990, but old balance plus detail-0000 movements equals 117233.530.',
      ],
    ],
    [
      'sample5.cod',
      [
        'Line 16 (record 9): trailer reports 15 countable record(s), but the file contains 14.',
        'Line 16 (record 9): trailer debit total is 16837.520, but detail-0000 movements sum to 0.000.',
        'Line 16 (record 9): trailer credit total is 3967.220, but detail-0000 movements sum to 6303.460.',
        'Line 9 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "112455446812".',
        'Line 3 (record 2.1): field "statement number" is "214", but the new balance record 8 specifies "225".',
        'Line 9 (record 2.1): field "statement number" is "214", but the new balance record 8 specifies "225".',
        'Line 13 (record 2.1): field "statement number" is "214", but the new balance record 8 specifies "225".',
        'Line 15 (record 8): new balance is -500012.100, but old balance plus detail-0000 movements equals 10307.560.',
      ],
    ],
    [
      'sample6.cod',
      [
        'Line 17 (record 9): trailer reports 15 countable record(s), but the file contains 14.',
        'Line 17 (record 9): trailer debit total is 16837.520, but detail-0000 movements sum to 767.823.',
        'Line 17 (record 9): trailer credit total is 3967.220, but detail-0000 movements sum to 4535.640.',
        'Line 9 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "112455446812".',
        'Line 3 (record 2.1): field "statement number" is "214", but the new balance record 8 specifies "225".',
        'Line 9 (record 2.1): field "statement number" is "214", but the new balance record 8 specifies "225".',
        'Line 13 (record 2.1): field "statement number" is "214", but the new balance record 8 specifies "225".',
        'Line 15 (record 8): new balance is -500012.100, but old balance plus detail-0000 movements equals 7771.917.',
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
        'Line 3 (record 2.1): field "statement number" is "034", but the new balance record 8 specifies "139".',
        'Line 21 (record 8): new balance is 17832.120, but old balance plus detail-0000 movements equals 17677.120.',
      ],
    ],
    ['sample8.cod', ['Line 8 (record 9): trailer says another file follows, but no further statement was found.']],
    [
      'sample9.cod',
      [
        'Line 9 (record 9): trailer reports 22 countable record(s), but the file contains 7.',
        'Line 9 (record 9): trailer credit total is 80.000, but detail-0000 movements sum to 5.000.',
        'Line 3 (record 2.1): structured communication "101", field "reference" must be a valid structured communication (check digits do not match), got "000003505158".',
        'Line 8 (record 8): new balance is 17832.120, but old balance plus detail-0000 movements equals 17757.120.',
      ],
    ],
  ];

  it.effect.each(Array.map(rejectedSamples, ([name, messages]) => ({ name, messages })))('rejects $name', ({ name, messages }) =>
    Effect.sync(() => {
      expect(
        Function.pipe(
          decodeCodaResult(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')),
          Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
        )
      ).toEqual(messages);
    })
  );

  it.effect('decodes a statement with grouped detail movements', () =>
    Effect.sync(() => {
      const document = success(decodeCodaResult(readFileSync(new URL(`./fixtures/sample10.cod`, import.meta.url), 'utf8')))[0]!;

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
    })
  );

  it.effect('decodes a statement without detail movement records', () =>
    Effect.sync(() => {
      const document = success(decodeCodaResult(readFileSync(new URL(`./fixtures/sample11.cod`, import.meta.url), 'utf8')))[0]!;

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
    })
  );
});

describe('record validation', () => {
  const belgian = `539007547034 EUR BE   ${String.repeat(15)(' ')}`;
  const foreign = `${String.padEnd(34, ' ')('GB33BUKB20201555555555')}GBP`;

  it.effect.each([
    { structure: '0', field: belgian, number: '539007547034', currency: 'EUR' },
    { structure: '1', field: foreign, number: 'GB33BUKB20201555555555', currency: 'GBP' },
    { structure: '3', field: foreign, number: 'GB33BUKB20201555555555', currency: 'GBP' },
  ])('parses account structure $structure', ({ structure, field, number, currency }) =>
    Effect.sync(() => {
      const lines = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      lines[1] = `${String.slice(0, 1)(lines[1]!)}${structure}${String.slice(1 + structure.length)(lines[1]!)}`;
      lines[1] = `${String.slice(0, 5)(lines[1]!)}${field}${String.slice(5 + field.length)(lines[1]!)}`;
      lines[9] = `${String.slice(0, 4)(lines[9]!)}${field}${String.slice(4 + field.length)(lines[9]!)}`;

      const documents = success(decodeCodaResult(Array.join(lines, '\n')));
      const account = { structure: Option.getOrThrow(Number.parse(structure)), number, currency };
      expect(documents[0]!.oldBalance?.account).toEqual(account);
      expect(documents[0]!.newBalance?.account).toEqual(account);
    })
  );

  it.effect('reports invalid account structure, currency and number', () =>
    Effect.sync(() => {
      const structure = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      structure[1] = `${String.slice(0, 1)(structure[1]!)}9${String.slice(1 + '9'.length)(structure[1]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(structure, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('field "account structure" must be 0, 1, 2 or 3')(message)
        )
      ).toBe(true);

      const currency = Array.map(
        Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))),
        (line, index) => (index === 1 || index === 9 ? String.replace('EUR', 'EU1')(line) : line)
      );
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(currency, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('field "currency" must be a 3-letter ISO currency code')(message)
        )
      ).toBe(true);

      const empty = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      empty[1] = `${String.slice(0, 1)(empty[1]!)}0${String.slice(1 + '0'.length)(empty[1]!)}`;
      empty[1] = `${String.slice(0, 5)(empty[1]!)}${String.repeat(37)(' ')}${String.slice(5 + String.repeat(37)(' ').length)(empty[1]!)}`;
      empty[9] = `${String.slice(0, 4)(empty[9]!)}${String.repeat(37)(' ')}${String.slice(4 + String.repeat(37)(' ').length)(empty[9]!)}`;
      const accountNumberMessages = Array.filter(
        Function.pipe(
          decodeCodaResult(Array.join(empty, '\n')),
          Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
        ),
        message => String.includes('field "account number" is empty')(message)
      );
      expect(accountNumberMessages).toHaveLength(2);
    })
  );

  it.effect.each([
    {
      field: 'movement amount',
      mutate: (lines: Array<string>) => {
        lines[2] = `${String.slice(0, 32)(lines[2]!)}ABC000000000000${String.slice(32 + 'ABC000000000000'.length)(lines[2]!)}`;
      },
      message: 'must be 15 digits',
    },
    {
      field: 'movement sign',
      mutate: (lines: Array<string>) => {
        lines[2] = `${String.slice(0, 31)(lines[2]!)}X${String.slice(31 + 'X'.length)(lines[2]!)}`;
      },
      message: 'must be "0" (credit) or "1" (debit)',
    },
    {
      field: 'old balance date',
      mutate: (lines: Array<string>) => {
        lines[1] = `${String.slice(0, 58)(lines[1]!)}31AB26${String.slice(58 + '31AB26'.length)(lines[1]!)}`;
      },
      message: 'must be a DDMMYY date',
    },
    {
      field: 'movement sequence number',
      mutate: (lines: Array<string>) => {
        lines[2] = `${String.slice(0, 2)(lines[2]!)}00X1${String.slice(2 + '00X1'.length)(lines[2]!)}`;
      },
      message: 'must contain digits only',
    },
    {
      field: 'communication type',
      mutate: (lines: Array<string>) => {
        lines[2] = `${String.slice(0, 61)(lines[2]!)}X${String.slice(61 + 'X'.length)(lines[2]!)}`;
      },
      message: 'must be "0" (unstructured) or "1" (structured)',
    },
    {
      field: 'communication format',
      mutate: (lines: Array<string>) => {
        lines[2] = `${String.slice(0, 61)(lines[2]!)}1${String.slice(61 + '1'.length)(lines[2]!)}`;
        lines[2] = `${String.slice(0, 62)(lines[2]!)}1X1${String.slice(62 + '1X1'.length)(lines[2]!)}`;
      },
      message: 'must be a 3-digit code',
    },
    {
      field: 'globalisation code',
      mutate: (lines: Array<string>) => {
        lines[2] = `${String.slice(0, 124)(lines[2]!)}X${String.slice(124 + 'X'.length)(lines[2]!)}`;
      },
      message: 'must contain digits only',
    },
    {
      field: 'information sequence number',
      mutate: (lines: Array<string>) => {
        lines[3] = `${String.slice(0, 2)(lines[3]!)}00X1${String.slice(2 + '00X1'.length)(lines[3]!)}`;
      },
      message: 'must contain digits only',
    },
    {
      field: 'free communication sequence number',
      mutate: (lines: Array<string>) => {
        lines[10] = `${String.slice(0, 2)(lines[10]!)}00X1${String.slice(2 + '00X1'.length)(lines[10]!)}`;
      },
      message: 'must contain digits only',
    },
    {
      field: 'free communication detail number',
      mutate: (lines: Array<string>) => {
        lines[10] = `${String.slice(0, 6)(lines[10]!)}00X1${String.slice(6 + '00X1'.length)(lines[10]!)}`;
      },
      message: 'must contain digits only',
    },
    {
      field: 'header creation date',
      mutate: (lines: Array<string>) => {
        lines[0] = `${String.slice(0, 5)(lines[0]!)}31AB26${String.slice(5 + '31AB26'.length)(lines[0]!)}`;
      },
      message: 'must be a DDMMYY date',
    },
    {
      field: 'header version',
      mutate: (lines: Array<string>) => {
        lines[0] = `${String.slice(0, 127)(lines[0]!)}X${String.slice(127 + 'X'.length)(lines[0]!)}`;
      },
      message: 'must contain digits only',
    },
    {
      field: 'old balance sign',
      mutate: (lines: Array<string>) => {
        lines[1] = `${String.slice(0, 42)(lines[1]!)}X${String.slice(42 + 'X'.length)(lines[1]!)}`;
      },
      message: 'must be "0" (credit) or "1" (debit)',
    },
    {
      field: 'old balance amount',
      mutate: (lines: Array<string>) => {
        lines[1] = `${String.slice(0, 43)(lines[1]!)}ABC000000000000${String.slice(43 + 'ABC000000000000'.length)(lines[1]!)}`;
      },
      message: 'must be 15 digits',
    },
    {
      field: 'new balance sign',
      mutate: (lines: Array<string>) => {
        lines[9] = `${String.slice(0, 41)(lines[9]!)}X${String.slice(41 + 'X'.length)(lines[9]!)}`;
      },
      message: 'must be "0" (credit) or "1" (debit)',
    },
    {
      field: 'new balance amount',
      mutate: (lines: Array<string>) => {
        lines[9] = `${String.slice(0, 42)(lines[9]!)}ABC000000000000${String.slice(42 + 'ABC000000000000'.length)(lines[9]!)}`;
      },
      message: 'must be 15 digits',
    },
    {
      field: 'new balance date',
      mutate: (lines: Array<string>) => {
        lines[9] = `${String.slice(0, 57)(lines[9]!)}31AB26${String.slice(57 + '31AB26'.length)(lines[9]!)}`;
      },
      message: 'must be a DDMMYY date',
    },
    {
      field: 'movement entry date',
      mutate: (lines: Array<string>) => {
        lines[2] = `${String.slice(0, 115)(lines[2]!)}31AB26${String.slice(115 + '31AB26'.length)(lines[2]!)}`;
      },
      message: 'must be a DDMMYY date',
    },
    {
      field: 'trailer record count',
      mutate: (lines: Array<string>) => {
        lines[12] = `${String.slice(0, 16)(lines[12]!)}XXXXXX${String.slice(16 + 'XXXXXX'.length)(lines[12]!)}`;
      },
      message: 'must contain digits only',
    },
    {
      field: 'trailer debit total',
      mutate: (lines: Array<string>) => {
        lines[12] = `${String.slice(0, 22)(lines[12]!)}ABC000000000000${String.slice(22 + 'ABC000000000000'.length)(lines[12]!)}`;
      },
      message: 'must be 15 digits',
    },
    {
      field: 'trailer credit total',
      mutate: (lines: Array<string>) => {
        lines[12] = `${String.slice(0, 37)(lines[12]!)}ABC000000000000${String.slice(37 + 'ABC000000000000'.length)(lines[12]!)}`;
      },
      message: 'must be 15 digits',
    },
    {
      field: 'trailer multiple file code',
      mutate: (lines: Array<string>) => {
        lines[12] = `${String.slice(0, 127)(lines[12]!)}X${String.slice(127 + 'X'.length)(lines[12]!)}`;
      },
      message: 'must contain digits only',
    },
  ])('reports a malformed $field', ({ mutate, message }) =>
    Effect.sync(() => {
      const lines = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      mutate(lines);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(lines, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          issueMessage => String.includes(message)(issueMessage)
        )
      ).toBe(true);
    })
  );

  it.effect('accepts an unknown value date and rejects an invalid one', () =>
    Effect.sync(() => {
      const unknownDate = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      unknownDate[2] = `${String.slice(0, 47)(unknownDate[2]!)}000000${String.slice(47 + '000000'.length)(unknownDate[2]!)}`;
      expect(success(decodeCodaResult(Array.join(unknownDate, '\n')))[0]!.movements[0]!.valueDate).toBeNull();

      const invalidDate = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      invalidDate[2] = `${String.slice(0, 47)(invalidDate[2]!)}999999${String.slice(47 + '999999'.length)(invalidDate[2]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(invalidDate, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('is not a valid DDMMYY date')(message)
        )
      ).toBe(true);
    })
  );

  it.effect('reports duplicate and out-of-order records', () =>
    Effect.sync(() => {
      const duplicateHeader = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      duplicateHeader.splice(1, 0, duplicateHeader[0]!);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(duplicateHeader, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('duplicate header record 0')(message)
        )
      ).toBe(true);

      const headerNotFirst = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      const [header] = headerNotFirst.splice(0, 1);
      headerNotFirst.splice(1, 0, header!);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(headerNotFirst, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('header record 0 must be the first')(message)
        )
      ).toBe(true);

      const duplicateOldBalance = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      duplicateOldBalance.splice(2, 0, duplicateOldBalance[1]!);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(duplicateOldBalance, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('duplicate old balance record 1')(message)
        )
      ).toBe(true);

      const duplicateNewBalance = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      duplicateNewBalance.splice(10, 0, duplicateNewBalance[9]!);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(duplicateNewBalance, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('duplicate new balance record 8')(message)
        )
      ).toBe(true);

      const movementFirst = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      const [movement] = movementFirst.splice(2, 1);
      movementFirst.splice(1, 0, movement!);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(movementFirst, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('must follow the old balance record 1')(message)
        )
      ).toBe(true);

      const freeFirst = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      const [freeCommunication] = freeFirst.splice(10, 1);
      freeFirst.splice(9, 0, freeCommunication!);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(freeFirst, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('must follow the new balance record 8')(message)
        )
      ).toBe(true);

      const newBalanceFirst = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      const [newBalance] = newBalanceFirst.splice(9, 1);
      newBalanceFirst.splice(1, 0, newBalance!);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(newBalanceFirst, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('new balance record 8 must follow the old balance record 1')(message)
        )
      ).toBe(true);

      const missingNewBalance = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      missingNewBalance.splice(9, 1);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(missingNewBalance, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('Missing required new balance record 8')(message)
        )
      ).toBe(true);

      const movementAfterNewBalance = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      const [lateMovement] = movementAfterNewBalance.splice(2, 1);
      movementAfterNewBalance.splice(9, 0, lateMovement!);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(movementAfterNewBalance, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('must precede the new balance record 8')(message)
        )
      ).toBe(true);
    })
  );

  it.effect('reports trailer credit mismatches and invalid multiple file codes', () =>
    Effect.sync(() => {
      const credit = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      credit[12] = `${String.slice(0, 37)(credit[12]!)}000000000000001${String.slice(37 + '000000000000001'.length)(credit[12]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(credit, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('trailer credit total')(message)
        )
      ).toBe(true);

      const code = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      code[12] = `${String.slice(0, 127)(code[12]!)}3${String.slice(127 + '3'.length)(code[12]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(code, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('field "multiple file code" must be 1 or 2')(message)
        )
      ).toBe(true);

      const invalidCount = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      invalidCount[12] = `${String.slice(0, 16)(invalidCount[12]!)}XXXXXX${String.slice(16 + 'XXXXXX'.length)(invalidCount[12]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(invalidCount, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('field "record count" must contain digits only')(message)
        )
      ).toBe(true);
    })
  );

  it.effect('can skip trailer record 9 validation', () =>
    Effect.sync(() => {
      const totals = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      totals[12] = `${String.slice(0, 37)(totals[12]!)}000000000000001${String.slice(37 + '000000000000001'.length)(totals[12]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(totals, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('trailer credit total')(message)
        )
      ).toBe(true);
      expect(success(decodeCodaResult(Array.join(totals, '\n'), { validateTrailer: false }))[0]!.trailer?.creditTotal).toBe(0.001);

      const count = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      count[12] = `${String.slice(0, 16)(count[12]!)}000010${String.slice(16 + '000010'.length)(count[12]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(count, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('trailer reports')(message)
        )
      ).toBe(true);
      expect(success(decodeCodaResult(Array.join(count, '\n'), { validateTrailer: false }))[0]!.trailer?.recordCount).toBe(10);

      const code = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      code[12] = `${String.slice(0, 127)(code[12]!)}3${String.slice(127 + '3'.length)(code[12]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(code, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('multiple file code')(message)
        )
      ).toBe(true);
      expect(success(decodeCodaResult(Array.join(code, '\n'), { validateTrailer: false }))[0]!.trailer?.multipleFileCode).toBe(3);

      const marker = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      marker[12] = `${String.slice(0, 127)(marker[12]!)}1`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(marker, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('another file follows')(message)
        )
      ).toBe(true);
      expect(success(decodeCodaResult(Array.join(marker, '\n'), { validateTrailer: false }))).toHaveLength(1);
    })
  );

  it.effect('handles empty input, BOM and CRLF line endings', () =>
    Effect.sync(() => {
      const messages = Function.pipe(decodeCodaResult(''), Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) }));
      expect(Array.filter(messages, message => String.includes('Missing required')(message))).toHaveLength(3);

      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(
              Array.join(
                [
                  '',
                  Array.fromIterable(
                    String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
                  )[0]!,
                ],
                '\n'
              )
            ),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('record unknown')(message)
        )
      ).toBe(true);

      const crlf = success(
        decodeCodaResult(`\uFEFF${String.replaceAll('\n', '\r\n')(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))}`)
      );
      expect(crlf).toHaveLength(1);
    })
  );

  it.effect('reports orphan information records and unknown article codes', () =>
    Effect.sync(() => {
      const orphan = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      orphan.splice(5, 1);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(orphan, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('no information record 3.1')(message)
        )
      ).toBe(true);

      const badInfoSequence = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      badInfoSequence[5] = `${String.slice(0, 2)(badInfoSequence[5]!)}00X1${String.slice(2 + '00X1'.length)(badInfoSequence[5]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(badInfoSequence, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('must contain digits only')(message)
        )
      ).toBe(true);

      const badInfoCommunication = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      badInfoCommunication[5] = `${String.slice(0, 39)(badInfoCommunication[5]!)}X${String.slice(39 + 'X'.length)(badInfoCommunication[5]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(badInfoCommunication, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('must be "0" (unstructured) or "1" (structured)')(message)
        )
      ).toBe(true);

      const unknownInfo = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      unknownInfo[5] = `${String.slice(0, 1)(unknownInfo[5]!)}9${String.slice(1 + '9'.length)(unknownInfo[5]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(unknownInfo, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('unknown article code')(message)
        )
      ).toBe(true);
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(unknownInfo, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('no information record 3.1')(message)
        )
      ).toBe(true);

      const unknownMovement = Array.fromIterable(
        String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))
      );
      unknownMovement[2] = `${String.slice(0, 1)(unknownMovement[2]!)}9${String.slice(1 + '9'.length)(unknownMovement[2]!)}`;
      expect(
        Array.some(
          Function.pipe(
            decodeCodaResult(Array.join(unknownMovement, '\n')),
            Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) })
          ),
          message => String.includes('unknown article code')(message)
        )
      ).toBe(true);
    })
  );

  it.effect('continues the information record identified by sequence and detail number', () =>
    Effect.sync(() => {
      const lines = Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));
      lines.splice(6, 0, `${String.slice(0, 6)(lines[5]!)}0001${String.slice(6 + '0001'.length)(lines[5]!)}`);
      lines[13] = `${String.slice(0, 16)(lines[13]!)}000010${String.slice(16 + '000010'.length)(lines[13]!)}`;

      const information = success(decodeCodaResult(Array.join(lines, '\n')))[0]!.movements[0]!.information;

      expect(information).toHaveLength(2);
      expect(information[0]?.communication.text).toContain('Reference INV-2026-001');
      expect(information[1]?.communication.text).not.toContain('Reference INV-2026-001');
    })
  );
});

describe('continuation record ordering', () => {
  const loadLines = (name: string): Array<string> =>
    Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))));

  const messagesOf = (lines: ReadonlyArray<string>): Array<string> =>
    Function.pipe(decodeCodaResult(Array.join(lines, '\n')), Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) }));

  // Inserting lines changes the trailer countable-record count; rebuild it so only the ordering problem is reported.
  const withTrailerCount = (lines: Array<string>): Array<string> => {
    const counted = Array.length(Array.filter(lines, line => line.length === 128 && ['1', '2', '3', '8'].includes(line[0]!)));
    const trailerIndex = Option.getOrThrow(Array.findLastIndex(lines, line => line[0] === '9'));
    lines[trailerIndex] =
      `${String.slice(0, 16)(lines[trailerIndex]!)}${String.padStart(6, '0')(`${counted}`)}${String.slice(22)(lines[trailerIndex]!)}`;
    return lines;
  };

  it.effect('rejects a 2.3 record that arrives before its 2.2 record', () =>
    Effect.sync(() => {
      const lines = loadLines('structured-127.coda');
      const [continuation] = lines.splice(3, 1);
      lines.splice(4, 0, continuation!);

      const messages = messagesOf(lines);
      expect(
        Array.some(messages, message => String.includes('Line 4 (record 2.3)')(message) && String.includes('must follow record 2.2')(message))
      ).toBe(true);
    })
  );

  it.effect('rejects a duplicate 2.2 record', () =>
    Effect.sync(() => {
      const lines = loadLines('sample.coda');
      lines.splice(9, 0, lines[8]!);

      expect(messagesOf(withTrailerCount(lines))).toEqual([
        'Line 10 (record 2.2): duplicate record 2.2 for movement with sequence number 2 and detail number 0.',
      ]);
    })
  );

  it.effect('rejects a duplicate 2.3 record', () =>
    Effect.sync(() => {
      const lines = loadLines('structured-127.coda');
      lines.splice(5, 0, lines[4]!);

      expect(messagesOf(withTrailerCount(lines))).toEqual([
        'Line 6 (record 2.3): duplicate record 2.3 for movement with sequence number 1 and detail number 0.',
      ]);
    })
  );

  it.effect('rejects a duplicate movement record 2.1', () =>
    Effect.sync(() => {
      const lines = loadLines('sample.coda');
      lines.splice(5, 0, lines[2]!);

      expect(messagesOf(withTrailerCount(lines))).toEqual([
        'Line 6 (record 2.1): duplicate movement record 2.1 with sequence number 1 and detail number 0.',
      ]);
    })
  );

  it.effect('rejects an information record whose detail number matches no movement', () =>
    Effect.sync(() => {
      const lines = loadLines('sample.coda');
      lines[5] = `${String.slice(0, 6)(lines[5]!)}0099${String.slice(10)(lines[5]!)}`;

      expect(Array.some(messagesOf(lines), message => String.includes('detail number 99')(message))).toBe(true);
    })
  );

  it.effect('rejects a bad 3.1 detail without cascading onto a later valid 3.1', () =>
    Effect.sync(() => {
      const lines = loadLines('sample.coda');
      const info = lines[5]!;
      lines.splice(6, 0, `${String.slice(0, 6)(info)}0099${String.slice(10)(info)}`);
      lines.splice(7, 0, `${String.slice(0, 6)(info)}0001${String.slice(10)(info)}`);

      expect(messagesOf(withTrailerCount(lines))).toEqual([
        'Line 7 (record 3.1): information record 3.1 with sequence number 1 and detail number 99 matches no movement record 2.1 detail and is not the next detail number 1 for that sequence.',
      ]);
    })
  );

  it.effect('rejects a duplicate information record 3.1', () =>
    Effect.sync(() => {
      const lines = loadLines('sample.coda');
      lines.splice(7, 0, lines[5]!);

      expect(messagesOf(withTrailerCount(lines))).toEqual([
        'Line 8 (record 3.1): duplicate information record 3.1 with sequence number 1 and detail number 0.',
      ]);
    })
  );

  it.effect('rejects a 3.3 record that arrives before its 3.2 record', () =>
    Effect.sync(() => {
      const lines = loadLines('sample.coda');
      lines.splice(6, 0, `${String.slice(0, 1)(lines[6]!)}3${String.slice(2)(lines[6]!)}`);

      expect(messagesOf(withTrailerCount(lines))).toEqual([
        'Line 7 (record 3.3): record 3.3 for information record with sequence number 1 and detail number 0 must follow record 3.2.',
      ]);
    })
  );

  it.effect('rejects a duplicate 3.2 record', () =>
    Effect.sync(() => {
      const lines = loadLines('sample.coda');
      lines.splice(7, 0, lines[6]!);

      expect(messagesOf(withTrailerCount(lines))).toEqual([
        'Line 8 (record 3.2): duplicate record 3.2 for information record with sequence number 1 and detail number 0.',
      ]);
    })
  );

  it.effect('rejects a duplicate record 4 detail', () =>
    Effect.sync(() => {
      const lines = loadLines('sample.coda');
      lines.splice(11, 0, lines[10]!);

      expect(messagesOf(lines)).toEqual([
        'Line 12 (record 4): duplicate or out-of-order free communication record 4 with sequence number 1 and detail number 0; expected detail number 1.',
      ]);
    })
  );

  it.effect('rejects swapped record 4 details', () =>
    Effect.sync(() => {
      const lines = loadLines('sample.coda');
      const [freeCommunication] = lines.splice(10, 1);
      lines.splice(11, 0, freeCommunication!);

      expect(messagesOf(lines)).toEqual([
        'Line 12 (record 4): duplicate or out-of-order free communication record 4 with sequence number 1 and detail number 0; expected detail number 2.',
      ]);
    })
  );
});

describe('continuity checks', () => {
  const sampleLines = (): Array<string> =>
    Array.fromIterable(String.split('\n')(String.trimEnd(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8'))));

  const messagesOf = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
    Function.pipe(decodeCodaResult(Array.join(lines, '\n')), Result.match({ onSuccess: () => [], onFailure: issues => Array.map(issues, format) }));

  it.effect('reports a new balance that does not equal the old balance plus movements', () =>
    Effect.sync(() => {
      const lines = sampleLines();
      lines[9] = `${String.slice(0, 42)(lines[9]!)}000000000000001${String.slice(57)(lines[9]!)}`;

      expect(
        Array.some(messagesOf(lines), message => String.includes('new balance is 0.001, but old balance plus detail-0000 movements equals')(message))
      ).toBe(true);
    })
  );

  it.effect('skips the balance equation when a movement cannot be parsed', () =>
    Effect.sync(() => {
      const lines = sampleLines();
      lines[2] = `${String.slice(0, 32)(lines[2]!)}ABC000000000000${String.slice(47)(lines[2]!)}`;
      lines[9] = `${String.slice(0, 42)(lines[9]!)}000000000000001${String.slice(57)(lines[9]!)}`;

      const messages = messagesOf(lines);
      expect(Array.some(messages, message => String.includes('field "amount" must be 15 digits')(message))).toBe(true);
      expect(Array.some(messages, message => String.includes('old balance plus detail-0000 movements')(message))).toBe(false);
    })
  );

  it.effect('reports a new balance statement number that disagrees with the movements', () =>
    Effect.sync(() => {
      const lines = sampleLines();
      lines[9] = `${String.slice(0, 1)(lines[9]!)}999${String.slice(4)(lines[9]!)}`;

      expect(
        Array.some(messagesOf(lines), message =>
          String.includes('field "statement number" is "001", but the new balance record 8 specifies "999"')(message)
        )
      ).toBe(true);
    })
  );

  it.effect('reports a new balance account that disagrees with the old balance account', () =>
    Effect.sync(() => {
      const lines = sampleLines();
      lines[9] = `${String.slice(0, 4)(lines[9]!)}X${String.slice(5)(lines[9]!)}`;

      expect(
        Array.some(
          messagesOf(lines),
          message => String.includes('field "account number" is')(message) && String.includes('but the old balance record specifies')(message)
        )
      ).toBe(true);
    })
  );

  it.effect('reports movement blocks out of sequence order', () =>
    Effect.sync(() => {
      const lines = sampleLines();
      const reordered = [...lines.slice(0, 2), lines[7]!, lines[8]!, lines[2]!, lines[3]!, lines[4]!, lines[5]!, lines[6]!, ...lines.slice(9)];

      expect(Array.some(messagesOf(reordered), message => String.includes('is out of order')(message))).toBe(true);
    })
  );

  it.effect('reports a statement number that does not increase for the same account', () =>
    Effect.sync(() => {
      const lines = sampleLines();
      lines[12] = `${String.slice(0, 127)(lines[12]!)}1`;
      const messages = messagesOf([...lines, ...sampleLines()]);

      expect(
        Array.some(
          messages,
          message => String.includes('statement number') && String.includes('does not increase over previous statement number')(message)
        )
      ).toBe(true);
    })
  );

  it.effect('accepts a separate-application file with zeroed balances', () =>
    Effect.sync(() => {
      const lines = sampleLines();
      lines[0] = `${String.slice(0, 83)(lines[0]!)}00001${String.slice(88)(lines[0]!)}`;
      lines[1] = `${String.slice(0, 43)(lines[1]!)}000000000000000${String.slice(58)(lines[1]!)}`;
      lines[9] = `${String.slice(0, 42)(lines[9]!)}000000000000000${String.slice(57)(lines[9]!)}`;

      const document = success(decodeCodaResult(Array.join(lines, '\n')))[0]!;
      expect(document.header?.separateApplicationCode).toBe('00001');
      expect(document.oldBalance?.balance.amount).toBe(0);
      expect(document.newBalance?.balance.amount).toBe(0);
      expect(document.movements).toHaveLength(2);
    })
  );

  it.effect('allows only the documented 9999 sequence reset', () =>
    Effect.sync(() => {
      const withSequences = (first: string, second: string): Array<string> => {
        const lines = sampleLines();
        for (const index of [2, 3, 4, 5, 6]) lines[index] = `${String.slice(0, 2)(lines[index]!)}${first}${String.slice(6)(lines[index]!)}`;
        for (const index of [7, 8]) lines[index] = `${String.slice(0, 2)(lines[index]!)}${second}${String.slice(6)(lines[index]!)}`;
        return lines;
      };
      const outOfOrder = (lines: ReadonlyArray<string>): boolean =>
        Array.some(messagesOf(lines), message => String.includes('is out of order')(message));

      expect(success(decodeCodaResult(Array.join(withSequences('9999', '0001'), '\n')))[0]!.movements).toHaveLength(2);
      expect(outOfOrder(withSequences('9999', '0555'))).toBe(true);
      expect(outOfOrder(withSequences('9998', '0001'))).toBe(true);
    })
  );

  it.effect('rejects punctuation in structure 1 account numbers', () =>
    Effect.sync(() => {
      const lines = sampleLines();
      lines[1] = `${String.slice(0, 1)(lines[1]!)}1${String.slice(2)(lines[1]!)}`;
      lines[1] = `${String.slice(0, 5)(lines[1]!)}@${String.slice(6)(lines[1]!)}`;
      lines[9] = `${String.slice(0, 4)(lines[9]!)}@${String.slice(5)(lines[9]!)}`;

      expect(Array.some(messagesOf(lines), message => String.includes('field "account number" must be alphanumeric')(message))).toBe(true);
    })
  );

  it.effect('rejects truncated structured payloads by format', () =>
    Effect.sync(() => {
      expect(failure(decodeStructuredCommunication('113', '123'))).toEqual([
        { field: 'payload', value: '123', expected: 'must be at least 108 characters for format 113' },
      ]);
      expect(failure(decodeStructuredCommunication('105', '000000001000000'))).toEqual([
        { field: 'payload', value: '000000001000000', expected: 'must be at least 74 characters for format 105' },
      ]);
    })
  );
});

describe('decodeStructuredCommunication', () => {
  it.effect('decodes OGM and ISO 11649 references and checks their validation digits', () =>
    Effect.sync(() => {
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
      expect(failure(decodeStructuredCommunication('103', ''))).toEqual([
        { field: 'payload', value: '', expected: 'must be at least 12 characters for format 103' },
      ]);

      expect(failure(decodeStructuredCommunication('100', 'BE68539007547034'))).toEqual([
        { field: 'reference', value: 'BE68539007547034', expected: 'must be a valid ISO 11649 creditor reference' },
      ]);
      expect(failure(decodeStructuredCommunication('101', '123'))).toEqual([
        { field: 'payload', value: '123', expected: 'must be at least 12 characters for format 101' },
      ]);
    })
  );

  it.effect('decodes ATM/POS debit fields', () =>
    Effect.sync(() => {
      const payload = Array.join(
        [
          '6703230000002371',
          '1',
          '000123',
          '000001',
          '031126',
          '1430',
          '1',
          String.padEnd(16, ' ')('TERMINAL NAME'),
          String.padEnd(10, ' ')('BRUSSELS'),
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
    })
  );

  it.effect('reports one issue per malformed field', () =>
    Effect.sync(() => {
      const payload = Array.join(
        [
          '6703230000002371',
          '1',
          '000123',
          '000001',
          '999999',
          '2561',
          '1',
          String.padEnd(16, ' ')('TERMINAL NAME'),
          String.padEnd(10, ' ')('BRUSSELS'),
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
    })
  );

  it.effect('validates minimum flags, country codes and optional dates', () =>
    Effect.sync(() => {
      expect(
        success(decodeStructuredCommunication('106', Array.join(['000000001000000', '000000002000000', '000100000000', '1', '000000001000000'], '')))
      ).toMatchObject({ _tag: 'calculation', minimum: true });
      expect(
        success(decodeStructuredCommunication('106', Array.join(['000000001000000', '000000002000000', '000100000000', '2', '000000001000000'], '')))
      ).toMatchObject({ _tag: 'calculation', minimum: false });
      expect(
        failure(decodeStructuredCommunication('106', Array.join(['000000001000000', '000000002000000', '000100000000', '3', '000000001000000'], '')))
      ).toEqual([{ field: 'minimum', value: '3', expected: 'must be 1 (minimum applicable) or 2 (minimum not applicable)' }]);

      const format105 = Array.join(
        ['000000001000000', '000000002000000', '000100000000', 'EUR', String.padEnd(12, ' ')('COMM'), 'U1', '000000001000000'],
        ''
      );
      expect(failure(decodeStructuredCommunication('105', format105))).toEqual([
        { field: 'country', value: 'U1', expected: 'must be a 2-letter ISO country code' },
      ]);
      expect(success(decodeStructuredCommunication('105', String.replace('U1', 'US')(format105)))).toMatchObject({
        _tag: 'originalAmount',
        country: 'US',
      });

      const format123 = Array.join(['031126', '999999', '000000001000000', '000100000000', '0030', '1', String.padEnd(13, ' ')('G-1')], '');
      expect(success(decodeStructuredCommunication('123', format123))).toMatchObject({ _tag: 'feesAndCommissions', maturityDate: null });

      expect(
        failure(decodeStructuredCommunication('123', `${String.slice(0, 6)(format123)}12AB26${String.slice(6 + '12AB26'.length)(format123)}`))
      ).toEqual([{ field: 'maturityDate', value: '12AB26', expected: 'must be a DDMMYY date' }]);
    })
  );

  it.effect('reports non-numeric times', () =>
    Effect.sync(() => {
      const payload = Array.join(
        ['1', '000123', '001', '000001', '031126', '14A0', '1', String.padEnd(26, ' ')('TERMINAL'), String.padEnd(16, ' ')('REF')],
        ''
      );

      expect(payload).toHaveLength(69);
      expect(failure(decodeStructuredCommunication('114', payload))).toEqual([{ field: 'time', value: '14A0', expected: 'must be a HHMM time' }]);
    })
  );

  it.effect('decodes SEPA direct debit fields', () =>
    Effect.sync(() => {
      const payload = Array.join(
        [
          '031126',
          '2',
          '1',
          '0',
          String.padEnd(35, ' ')('BE91ZZZ0123456789'),
          String.padEnd(35, ' ')('MANDATE-42'),
          String.padEnd(62, ' ')('INVOICE 2026-001'),
          '0',
          'CO01',
        ],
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
    })
  );

  it.effect('accepts format 100 at its 5-character minimum and rejects shorter payloads', () =>
    Effect.sync(() => {
      expect(success(decodeStructuredCommunication('100', 'RF25A'))).toEqual({ _tag: 'creditorReference', reference: 'RF25A', valid: true });
      expect(failure(decodeStructuredCommunication('100', 'RF25'))).toEqual([
        { field: 'payload', value: 'RF25', expected: 'must be at least 5 characters for format 100' },
      ]);
    })
  );

  it.effect('keeps unknown formats as raw data', () =>
    Effect.sync(() => {
      expect(success(decodeStructuredCommunication('999', 'some future format'))).toEqual({
        _tag: 'unknownStructured',
        format: '999',
        raw: 'some future format',
      });
    })
  );

  it.effect.each([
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
  ])('returns $tag for format $format', ({ format, tag }) =>
    Effect.sync(() => {
      const payloads: Record<string, string> = { '100': 'RF18539007547034', '101': '123456789002', '102': '123456789002', '103': '000000000123' };

      expect(success(decodeStructuredCommunication(format, payloads[format] ?? String.repeat(146)(' ')))._tag).toBe(tag);
    })
  );
});

describe('CodaDocumentsFromString', () => {
  it.effect('decodes CODA text into an array of statements', () =>
    Effect.gen(function* () {
      const documents = yield* Schema.decodeEffect(CodaDocumentsFromString())(
        readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')
      );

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
      const documents = yield* Schema.decodeEffect(CodaDocumentsFromString())(
        readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')
      );
      const error = yield* Schema.encodeEffect(CodaDocumentsFromString())(documents).pipe(Effect.flip);

      expect(error.message).toContain('Encoding is not supported');
    })
  );
});

describe('field codecs', () => {
  it.effect('encodes signs, account structures and minimum flags', () =>
    Effect.sync(() => {
      expect(success(encodeCodaSignDigit('credit'))).toBe('0');
      expect(success(encodeCodaSignDigit('debit'))).toBe('1');
      expect(success(encodeAccountStructure(2))).toBe('2');
      expect(success(encodeMinimumFlag(true))).toBe('1');
      expect(success(encodeMinimumFlag(false))).toBe('2');
    })
  );

  it.effect('forbids encoding times and dates', () =>
    Effect.sync(() => {
      expect(Result.isFailure(encodeTime('14:30'))).toBe(true);
      expect(Result.isFailure(encodeCodaDate('2026-11-03'))).toBe(true);
    })
  );
});

describe('pipeable overloads', () => {
  it.effect('accepts the data-last form of the field and parser helpers', () =>
    Effect.sync(() => {
      const line = '0000123456789012345';
      expect(at(0, 4)(line)).toBe(at(line, 0, 4));
      expect(text(0, 4)(line)).toBe(text(line, 0, 4));
      expect(parseCodaDate(2000)('031126')).toEqual(parseCodaDate('031126', 2000));
      expect(success(decodeField<typeof CodaSignDigit>('1')(CodaSignDigit))).toBe('debit');
      expect(success(decodeCodaResult({ yearBase: 2000 })(readFileSync(new URL(`./fixtures/sample.coda`, import.meta.url), 'utf8')))).toHaveLength(1);
      expect(Result.isSuccess(decodeStructuredCommunication('999')('unknown payload'))).toBe(true);
    })
  );
});
