import { describe, expect, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';
import { readFileSync } from 'node:fs';

import { CodaDocumentsFromString, CodaParseOptions, decodeStructuredCommunication, parseCoda, parseCodaResult } from '#/index.ts';

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

const tags = (errors: ReadonlyArray<{ reason: { _tag: string } }>): ReadonlyArray<string> => errors.map(error => error.reason._tag);

const pad = (value: string, length: number): string => value.padEnd(length, ' ');

const sampleLines = (): Array<string> => fixture('sample.coda').trimEnd().split('\n');

const replaceAt = (line: string, start: number, value: string): string => line.slice(0, start - 1) + value + line.slice(start - 1 + value.length);

const parseLines = (lines: ReadonlyArray<string>) => parseCodaResult(lines.join('\n'));

describe('parseCoda', () => {
  it.effect('decodes every record type of a complete CODA statement', () =>
    Effect.gen(function* () {
      const documents = yield* parseCoda(fixture('sample.coda'));
      const document = documents[0]!;

      expect(documents).toHaveLength(1);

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
        balance: { sign: 'credit', amount: 12345.678 },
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
        balance: { sign: 'credit', amount: 11345.178 },
        date: '2026-11-03',
      });

      expect(document.freeCommunications).toEqual([{ sequenceNumber: 1, text: 'Thank you for banking with us. This is a synthetic fixture.' }]);

      expect(document.trailer).toEqual({ lineNumber: 13, recordCount: 9, debitTotal: 1250.5, creditTotal: 250, multipleFileCode: 2 });
    })
  );

  it.effect('accepts an empty statement with records 0, 1 and 9', () =>
    Effect.gen(function* () {
      const documents = yield* parseCoda(fixture('empty.coda'));
      const document = documents[0]!;

      expect(documents).toHaveLength(1);
      expect(document.header).not.toBeNull();
      expect(document.oldBalance).not.toBeNull();
      expect(document.movements).toEqual([]);
      expect(document.newBalance).toBeNull();
      expect(document.freeCommunications).toEqual([]);
      expect(document.trailer).toMatchObject({ recordCount: 1, debitTotal: 0, creditTotal: 0 });
    })
  );

  it.effect('parses several statements stored in one physical file', () =>
    Effect.gen(function* () {
      const first = sampleLines();
      first[12] = `${first[12]!.slice(0, 127)}1`;
      const second = sampleLines();
      const input = [...first, ...second].join('\n');

      const documents = yield* parseCoda(input);

      expect(documents).toHaveLength(2);
      expect(documents[0]!.movements).toHaveLength(2);
      expect(documents[0]!.trailer?.multipleFileCode).toBe(1);
      expect(documents[1]!.movements).toHaveLength(2);
      expect(documents[1]!.trailer?.lineNumber).toBe(26);
      expect(documents[1]!.trailer?.multipleFileCode).toBe(2);
    })
  );

  it.effect('decodes a structured communication split across records 2.1, 2.2 and 2.3', () =>
    Effect.gen(function* () {
      const documents = yield* parseCoda(fixture('structured-127.coda'));
      const communication = documents[0]!.movements[0]!.communication;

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
    Effect.gen(function* () {
      const statements = yield* parseCoda(fixture('sample.coda'), new CodaParseOptions({ yearBase: 1900 }));
      const document = statements[0]!;

      expect(document.header?.creationDate).toBe('1926-11-03');
      expect(document.oldBalance?.date).toBe('1926-10-31');

      const structured = yield* parseCoda(fixture('structured-127.coda'), new CodaParseOptions({ yearBase: 1900 }));
      expect(structured[0]!.movements[0]!.communication.parsed).toMatchObject({ settlementDate: '1926-11-03' });
    })
  );

  it.effect('fails with a CodaParsingError wrapping the first collected reason', () =>
    Effect.gen(function* () {
      const error = yield* parseCoda(fixture('errors.coda')).pipe(Effect.flip);

      expect(error._tag).toBe('CodaParsingError');
      expect(error.reason._tag).toBe('InvalidDateError');
      expect(error.message).toContain('CODA parsing failed with 6 errors');
      expect(error.reason.message.length).toBeGreaterThan(0);
    })
  );

  it.effect('uses singular wording when exactly one error is collected', () =>
    Effect.gen(function* () {
      const lines = sampleLines();
      lines[2] = replaceAt(lines[2]!, 48, '999999');

      const error = yield* parseCoda(lines.join('\n')).pipe(Effect.flip);
      expect(error.message).toContain('CODA parsing failed with 1 error:');
    })
  );

  it.effect('allows matching the concrete reason with Effect.catchReason', () =>
    Effect.gen(function* () {
      const value = yield* parseCoda(fixture('errors.coda')).pipe(
        Effect.catchReason('CodaParsingError', 'InvalidDateError', reason => Effect.succeed(reason.value))
      );

      expect(value).toBe('999999');
    })
  );
});

describe('parseCodaResult', () => {
  it('collects every record-level error instead of stopping at the first', () => {
    const { documents, errors } = parseCodaResult(fixture('errors.coda'));
    const document = documents[0]!;

    expect(tags(errors)).toEqual([
      'InvalidDateError',
      'InvalidSignError',
      'InvalidRecordLengthError',
      'UnknownRecordTypeError',
      'OrphanRecordError',
      'RecordCountMismatchError',
    ]);

    // Valid records are still decoded even though other records failed.
    expect(document.oldBalance).not.toBeNull();
    expect(document.oldBalance?.account.number).toBe('BE68539007547034');
    expect(document.movements).toEqual([]);
    expect(document.trailer).toMatchObject({ recordCount: 9 });

    for (const error of errors) {
      expect(error.message.length).toBeGreaterThan(0);
      expect(error.reason.message.length).toBeGreaterThan(0);
    }
  });

  it('reports missing required records', () => {
    const headerOnly = sampleLines()[0]!;
    const { errors } = parseCodaResult(headerOnly);
    const missing = errors.filter(error => error.reason._tag === 'MissingRecordError');

    expect(missing).toHaveLength(2);
    expect(missing.map(error => (error.reason as { recordType: string }).recordType)).toEqual(['1', '9']);
  });

  it('reports trailer totals that do not match the detail-0000 movements', () => {
    const lines = sampleLines();
    const trailer = lines[12]!;
    lines[12] = `${trailer.slice(0, 22)}000000000000001${trailer.slice(37)}`;

    const { errors } = parseCodaResult(lines.join('\n'));

    expect(tags(errors)).toContain('TotalMismatchError');
    expect(errors.find(error => error.reason._tag === 'TotalMismatchError')?.message).toContain('trailer debit total is 0.001');
  });

  it('does not compare trailer totals when a movement was dropped', () => {
    const lines = sampleLines();
    lines[2] = replaceAt(lines[2]!, 3, '00X1');

    const { errors } = parseCodaResult(lines.join('\n'));

    expect(tags(errors)).toContain('InvalidFieldError');
    expect(tags(errors)).not.toContain('TotalMismatchError');

    const truncated = sampleLines();
    truncated[2] = truncated[2]!.slice(0, 127);

    const truncatedErrors = parseCodaResult(truncated.join('\n')).errors;

    expect(tags(truncatedErrors)).toContain('InvalidRecordLengthError');
    expect(tags(truncatedErrors)).not.toContain('TotalMismatchError');
  });

  it('validates the multiple file marker between statements', () => {
    const lines = sampleLines();
    lines[12] = `${lines[12]!.slice(0, 127)}1`;

    const incomplete = parseCodaResult(lines.join('\n'));
    expect(tags(incomplete.errors)).toContain('MissingRecordError');
    expect(incomplete.errors.some(error => error.message.includes('another file follows'))).toBe(true);

    const extra = parseCodaResult([...sampleLines(), ...fixture('empty.coda').trimEnd().split('\n')].join('\n'));
    expect(tags(extra.errors)).toContain('RecordOrderError');
    expect(extra.errors.some(error => error.message.includes('last file'))).toBe(true);
  });

  it('collects per-field errors from structured communications', () => {
    const input = fixture('sample.coda').replace('123456789002', '123456789003');
    const { documents, errors } = parseCodaResult(input);
    const structured = errors.filter(error => error.reason._tag === 'InvalidStructuredFieldError');

    expect(structured).toHaveLength(1);
    expect(structured[0]!.reason).toMatchObject({ lineNumber: 3, recordType: '2.1', format: '101', field: 'reference', value: '123456789003' });
    expect(documents[0]!.movements[0]!.communication.parsed).toMatchObject({ valid: false });
  });
});

describe('record validation', () => {
  it('parses Belgian, foreign and foreign-IBAN account structures', () => {
    const belgian = '539007547034' + ' ' + 'EUR' + ' ' + 'BE' + '   ' + ' '.repeat(15);
    const foreign = pad('GB33BUKB20201555555555', 34) + 'GBP';

    const cases = [
      { structure: '0', field: belgian, number: '539007547034', currency: 'EUR' },
      { structure: '1', field: foreign, number: 'GB33BUKB20201555555555', currency: 'GBP' },
      { structure: '3', field: foreign, number: 'GB33BUKB20201555555555', currency: 'GBP' },
    ];

    for (const testCase of cases) {
      const lines = sampleLines();
      lines[1] = replaceAt(lines[1]!, 2, testCase.structure);
      lines[1] = replaceAt(lines[1]!, 6, testCase.field);
      lines[9] = replaceAt(lines[9]!, 5, testCase.field);

      const { documents, errors } = parseLines(lines);
      expect(errors, `structure ${testCase.structure}`).toEqual([]);

      const account = { structure: Number(testCase.structure), number: testCase.number, currency: testCase.currency };
      expect(documents[0]!.oldBalance?.account).toEqual(account);
      expect(documents[0]!.newBalance?.account).toEqual(account);
    }
  });

  it('reports invalid account structure, currency and number', () => {
    const structure = sampleLines();
    structure[1] = replaceAt(structure[1]!, 2, '9');
    expect(tags(parseLines(structure).errors)).toContain('UnknownAccountStructureError');

    const currency = sampleLines().map((line, index) => (index === 1 || index === 9 ? line.replace('EUR', 'EU1') : line));
    expect(parseLines(currency).errors.some(error => error.reason._tag === 'InvalidFieldError' && error.reason.field === 'currency')).toBe(true);

    const empty = sampleLines();
    empty[1] = replaceAt(empty[1]!, 2, '0');
    empty[1] = replaceAt(empty[1]!, 6, ' '.repeat(37));
    empty[9] = replaceAt(empty[9]!, 5, ' '.repeat(37));
    const accountNumberErrors = parseLines(empty).errors.filter(
      error => error.reason._tag === 'InvalidFieldError' && error.reason.field === 'account number'
    );
    expect(accountNumberErrors).toHaveLength(2);
  });

  it('reports malformed scalar fields', () => {
    const cases: ReadonlyArray<[(lines: Array<string>) => void, string]> = [
      [
        lines => {
          lines[2] = replaceAt(lines[2]!, 33, 'ABC000000000000');
        },
        'InvalidAmountError',
      ],
      [
        lines => {
          lines[2] = replaceAt(lines[2]!, 32, 'X');
        },
        'InvalidSignError',
      ],
      [
        lines => {
          lines[1] = replaceAt(lines[1]!, 59, '31AB26');
        },
        'InvalidDateError',
      ],
      [
        lines => {
          lines[2] = replaceAt(lines[2]!, 3, '00X1');
        },
        'InvalidFieldError',
      ],
      [
        lines => {
          lines[2] = replaceAt(lines[2]!, 62, 'X');
        },
        'InvalidFieldError',
      ],
      [
        lines => {
          lines[2] = replaceAt(lines[2]!, 62, '1');
          lines[2] = replaceAt(lines[2]!, 63, '1X1');
        },
        'InvalidFieldError',
      ],
      [
        lines => {
          lines[2] = replaceAt(lines[2]!, 125, 'X');
        },
        'InvalidFieldError',
      ],
      [
        lines => {
          lines[3] = replaceAt(lines[3]!, 3, '00X1');
        },
        'InvalidFieldError',
      ],
      [
        lines => {
          lines[10] = replaceAt(lines[10]!, 3, '00X1');
        },
        'InvalidFieldError',
      ],
      [
        lines => {
          lines[10] = replaceAt(lines[10]!, 7, '00X1');
        },
        'InvalidFieldError',
      ],
    ];

    for (const [mutate, tag] of cases) {
      const lines = sampleLines();
      mutate(lines);
      expect(tags(parseLines(lines).errors)).toContain(tag);
    }
  });

  it('accepts an unknown value date and rejects an invalid one', () => {
    const unknownDate = sampleLines();
    unknownDate[2] = replaceAt(unknownDate[2]!, 48, '000000');
    const unknownResult = parseLines(unknownDate);
    expect(unknownResult.errors).toEqual([]);
    expect(unknownResult.documents[0]!.movements[0]!.valueDate).toBeNull();

    const invalidDate = sampleLines();
    invalidDate[2] = replaceAt(invalidDate[2]!, 48, '999999');
    expect(tags(parseLines(invalidDate).errors)).toEqual(['InvalidDateError']);
  });

  it('reports duplicate and out-of-order records', () => {
    const duplicateHeader = sampleLines();
    duplicateHeader.splice(1, 0, duplicateHeader[0]!);
    expect(tags(parseLines(duplicateHeader).errors)).toContain('RecordOrderError');

    const headerNotFirst = sampleLines();
    const [header] = headerNotFirst.splice(0, 1);
    headerNotFirst.splice(1, 0, header!);
    expect(tags(parseLines(headerNotFirst).errors)).toContain('RecordOrderError');

    const duplicateOldBalance = sampleLines();
    duplicateOldBalance.splice(2, 0, duplicateOldBalance[1]!);
    expect(tags(parseLines(duplicateOldBalance).errors)).toContain('RecordOrderError');

    const duplicateNewBalance = sampleLines();
    duplicateNewBalance.splice(10, 0, duplicateNewBalance[9]!);
    expect(tags(parseLines(duplicateNewBalance).errors)).toContain('RecordOrderError');

    const movementFirst = sampleLines();
    const [movement] = movementFirst.splice(2, 1);
    movementFirst.splice(1, 0, movement!);
    expect(tags(parseLines(movementFirst).errors)).toContain('RecordOrderError');

    const freeFirst = sampleLines();
    const [freeCommunication] = freeFirst.splice(10, 1);
    freeFirst.splice(9, 0, freeCommunication!);
    expect(tags(parseLines(freeFirst).errors)).toContain('RecordOrderError');

    const newBalanceFirst = sampleLines();
    const [newBalance] = newBalanceFirst.splice(9, 1);
    newBalanceFirst.splice(1, 0, newBalance!);
    const outOfOrder = parseLines(newBalanceFirst);
    expect(tags(outOfOrder.errors)).toContain('RecordOrderError');
    expect(outOfOrder.documents[0]!.newBalance).toBeNull();

    const missingNewBalance = sampleLines();
    missingNewBalance.splice(9, 1);
    expect(parseLines(missingNewBalance).errors.some(error => error.reason._tag === 'MissingRecordError' && error.reason.recordType === '8')).toBe(
      true
    );
  });

  it('reports trailer credit mismatches and invalid multiple file codes', () => {
    const credit = sampleLines();
    credit[12] = replaceAt(credit[12]!, 38, '000000000000001');
    expect(parseLines(credit).errors.some(error => error.reason._tag === 'TotalMismatchError' && error.reason.kind === 'credit')).toBe(true);

    const code = sampleLines();
    code[12] = replaceAt(code[12]!, 128, '3');
    expect(parseLines(code).errors.some(error => error.reason._tag === 'InvalidFieldError' && error.reason.field === 'multiple file code')).toBe(
      true
    );

    const invalidCount = sampleLines();
    invalidCount[12] = replaceAt(invalidCount[12]!, 17, 'XXXXXX');
    expect(parseLines(invalidCount).errors.some(error => error.reason._tag === 'InvalidFieldError' && error.reason.field === 'record count')).toBe(
      true
    );
  });

  it('handles empty input, BOM and CRLF line endings', () => {
    const empty = parseCodaResult('');
    expect(empty.documents).toHaveLength(1);
    expect(empty.errors.filter(error => error.reason._tag === 'MissingRecordError')).toHaveLength(3);

    const crlf = parseCodaResult('\uFEFF' + fixture('sample.coda').replace(/\n/g, '\r\n'));
    expect(crlf.errors).toEqual([]);
    expect(crlf.documents).toHaveLength(1);
  });

  it('reports orphan information records and unknown article codes', () => {
    const orphan = sampleLines();
    orphan.splice(5, 1);
    expect(tags(parseLines(orphan).errors)).toContain('OrphanRecordError');

    const badInfoSequence = sampleLines();
    badInfoSequence[5] = replaceAt(badInfoSequence[5]!, 3, '00X1');
    expect(tags(parseLines(badInfoSequence).errors)).toContain('InvalidFieldError');

    const badInfoCommunication = sampleLines();
    badInfoCommunication[5] = replaceAt(badInfoCommunication[5]!, 40, 'X');
    expect(tags(parseLines(badInfoCommunication).errors)).toContain('InvalidFieldError');

    const unknownInfo = sampleLines();
    unknownInfo[5] = replaceAt(unknownInfo[5]!, 2, '9');
    const infoErrors = parseLines(unknownInfo).errors;
    expect(tags(infoErrors)).toContain('UnknownArticleCodeError');
    expect(tags(infoErrors)).toContain('OrphanRecordError');

    const unknownMovement = sampleLines();
    unknownMovement[2] = replaceAt(unknownMovement[2]!, 2, '9');
    expect(tags(parseLines(unknownMovement).errors)).toContain('UnknownArticleCodeError');
  });

  it('continues the information record identified by sequence and detail number', () => {
    const lines = sampleLines();
    lines.splice(6, 0, replaceAt(lines[5]!, 7, '0001'));

    const information = parseLines(lines).documents[0]!.movements[0]!.information;

    expect(information).toHaveLength(2);
    expect(information[0]?.communication.text).toContain('Reference INV-2026-001');
    expect(information[1]?.communication.text).not.toContain('Reference INV-2026-001');
  });
});

describe('decodeStructuredCommunication', () => {
  it('decodes OGM and ISO 11649 references and checks their validation digits', () => {
    const ogm = decodeStructuredCommunication('101', '123456789002');
    expect(ogm.value).toEqual({ _tag: 'structuredCommunication', reference: '123456789002', valid: true });
    expect(ogm.issues).toEqual([]);

    const invalid = decodeStructuredCommunication('101', '123456789003');
    expect(invalid.value).toMatchObject({ valid: false });
    expect(invalid.issues).toEqual([
      { field: 'reference', value: '123456789003', expected: 'must be a valid structured communication (check digits do not match)' },
    ]);

    const creditor = decodeStructuredCommunication('100', 'RF18539007547034');
    expect(creditor.value).toEqual({ _tag: 'creditorReference', reference: 'RF18539007547034', valid: true });
    expect(creditor.issues).toEqual([]);

    const zeroBase = decodeStructuredCommunication('101', '000000000097');
    expect(zeroBase.issues).toEqual([]);
    expect(zeroBase.value).toMatchObject({ reference: '000000000097', valid: true });

    expect(decodeStructuredCommunication('103', '000000000123').issues).toEqual([]);
    expect(decodeStructuredCommunication('103', '').issues).toEqual([{ field: 'reference', value: '', expected: 'must be a 12-digit number' }]);
  });

  it('decodes ATM/POS debit fields', () => {
    const payload = [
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
    ].join('');

    expect(payload).toHaveLength(108);
    const result = decodeStructuredCommunication('113', payload);
    expect(result.issues).toEqual([]);
    expect(result.value).toEqual({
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
    const payload = [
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
    ].join('');

    expect(payload).toHaveLength(108);
    const result = decodeStructuredCommunication('113', payload);

    expect(result.issues).toEqual([
      { field: 'date', value: '999999', expected: 'must be a valid DDMMYY date' },
      { field: 'time', value: '2561', expected: 'must be a valid HHMM time' },
      { field: 'originalAmount', value: 'ABC000000125050', expected: 'must contain digits only' },
      { field: 'currency', value: 'EU1', expected: 'must be a 3-letter ISO currency code' },
    ]);
    expect(result.value).toMatchObject({ date: null, time: null, originalAmount: null, currency: null });
  });

  it('validates minimum flags, country codes and optional dates', () => {
    const format106 = (minimum: string) => ['000000001000000', '000000002000000', '000100000000', minimum, '000000001000000'].join('');

    expect(decodeStructuredCommunication('106', format106('1')).value).toMatchObject({ _tag: 'calculation', minimum: true });
    expect(decodeStructuredCommunication('106', format106('2')).value).toMatchObject({ _tag: 'calculation', minimum: false });
    expect(decodeStructuredCommunication('106', format106('3')).issues).toEqual([
      { field: 'minimum', value: '3', expected: 'must be 1 (minimum applicable) or 2 (minimum not applicable)' },
    ]);

    const format105 = ['000000001000000', '000000002000000', '000100000000', 'EUR', pad('COMM', 12), 'U1', '000000001000000'].join('');
    expect(decodeStructuredCommunication('105', format105).issues).toEqual([
      { field: 'country', value: 'U1', expected: 'must be a 2-letter ISO country code' },
    ]);
    const valid105 = decodeStructuredCommunication('105', format105.replace('U1', 'US'));
    expect(valid105.issues).toEqual([]);
    expect(valid105.value).toMatchObject({ _tag: 'originalAmount', country: 'US' });

    const format123 = ['031126', '999999', '000000001000000', '000100000000', '0030', '1', pad('G-1', 13)].join('');
    const noFixedTerm = decodeStructuredCommunication('123', format123);
    expect(noFixedTerm.issues).toEqual([]);
    expect(noFixedTerm.value).toMatchObject({ _tag: 'feesAndCommissions', maturityDate: null });

    expect(decodeStructuredCommunication('123', replaceAt(format123, 7, '12AB26')).issues).toEqual([
      { field: 'maturityDate', value: '12AB26', expected: 'must be a DDMMYY date' },
    ]);
  });

  it('reports non-numeric times', () => {
    const payload = ['1', '000123', '001', '000001', '031126', '14A0', '1', pad('TERMINAL', 26), pad('REF', 16)].join('');

    expect(payload).toHaveLength(69);
    expect(decodeStructuredCommunication('114', payload).issues).toEqual([{ field: 'time', value: '14A0', expected: 'must be a HHMM time' }]);
  });

  it('decodes SEPA direct debit fields', () => {
    const payload = ['031126', '2', '1', '0', pad('BE91ZZZ0123456789', 35), pad('MANDATE-42', 35), pad('INVOICE 2026-001', 62), '0', 'CO01'].join('');

    expect(payload).toHaveLength(146);
    const result = decodeStructuredCommunication('127', payload);
    expect(result.issues).toEqual([]);
    expect(result.value).toEqual({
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
    expect(decodeStructuredCommunication('999', 'some future format').value).toEqual({
      _tag: 'unknownStructured',
      format: '999',
      raw: 'some future format',
    });
  });

  it('returns a tagged value for every structured format from Annex III', () => {
    const formats: Record<string, string> = {
      '100': 'creditorReference',
      '101': 'structuredCommunication',
      '102': 'reconstitutedStructuredCommunication',
      '103': 'referenceNumber',
      '105': 'originalAmount',
      '106': 'calculation',
      '108': 'closing',
      '111': 'posGlobalisation',
      '113': 'atmPosDebit',
      '114': 'posCredit',
      '115': 'terminalCashDeposit',
      '121': 'commercialBill',
      '122': 'billInterest',
      '123': 'feesAndCommissions',
      '124': 'creditCard',
      '125': 'credit',
      '126': 'termInvestment',
      '127': 'sepaDirectDebit',
    };

    for (const [format, tag] of Object.entries(formats)) {
      expect(decodeStructuredCommunication(format, '').value._tag).toBe(tag);
    }
  });
});

describe('CodaDocumentsFromString', () => {
  it.effect('decodes CODA text into an array of statements', () =>
    Effect.gen(function* () {
      const documents = yield* Schema.decodeEffect(CodaDocumentsFromString)(fixture('sample.coda'));

      expect(documents).toHaveLength(1);
      expect(documents[0]!.header?.creationDate).toBe('2026-11-03');
      expect(documents[0]!.movements).toHaveLength(2);
    })
  );

  it.effect('maps parser failures to a schema issue', () =>
    Effect.gen(function* () {
      const error = yield* Schema.decodeEffect(CodaDocumentsFromString)('not a CODA file').pipe(Effect.flip);

      expect(error._tag).toBe('SchemaError');
      expect(error.message).toContain('CODA parsing failed');
    })
  );

  it.effect('forbids encoding documents back to text', () =>
    Effect.gen(function* () {
      const documents = yield* Schema.decodeEffect(CodaDocumentsFromString)(fixture('sample.coda'));
      const error = yield* Schema.encodeEffect(CodaDocumentsFromString)(documents).pipe(Effect.flip);

      expect(error.message).toContain('Encoding is not supported');
    })
  );
});
