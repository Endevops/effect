/**
 * @description This oracle owns trailer validation in `@endevops/effect-coda`, checked on the issues a decode reports and the trailer fields it
 * returns. It owns the trailer parse and validation functions in `src/parser.ts`.
 *
 * ```ts
 * decodeCodaResult(statementWithDebitTotalOffByOneMilli); // → failure: trailer debit total disagrees with detail-0000 sum
 * decodeCodaResult(statementWithBrokenMovement); // → count still checked, totals skipped
 * decodeCodaResult(twoStatementsSecondAfterCode2); // → failure at the second statement's header line
 * ```
 *
 * The case that gets the promise wrong: a movement whose amount field is broken makes every movement sum unreliable, so totals comparison must step
 * aside while the record count still answers.
 *
 * The shared parts are the statement model — countable records by type, detail-0000 sums by sign in thousandths, and the reliability flag — read from
 * the raw lines independently of the parser. Each law compares one family of trailer messages against that model.
 *
 * For every generated statement, trailer debit and credit totals equal the detail-0000 sums. For every statement, the trailer record count equals the
 * countable records. When a movement cannot be parsed, totals messages are absent while count messages still appear. Multiple-file codes 1 and 2
 * constrain what may follow, only for statements that otherwise parse. The public Schema and the internal decoder agree on success and trailer
 * fields.
 *
 * Limits: structured-communication decoding, account structures, dates, and movement linking outside their trailer effects are outside this file. The
 * anonymized rejected fixtures keep their pinned spec expectations. Overall success in the public-agreement model also requires the balance
 * equation (old balance plus detail-0000 movements equals new balance when record 8 is present), since it now decides whether a statement
 * decodes at all. Statement-number monotonicity is not modeled; multi-statement cases instead rewrite later statements with increasing
 * numbers (see withStatementNumber) so they stay valid.
 */

import type { Observation } from '@tanstack/oracles';

import { differs, oracleProperty, pass } from '@tanstack/oracles';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';
import { readFileSync } from 'node:fs';

import { CodaDocumentsFromString } from './from-string.ts';
import { decodeCodaResult } from './parser.ts';

const formatIssue = SchemaIssue.makeFormatterDefault();

const fixtureLines = (name: string): Array<string> =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
    .trimEnd()
    .split('\n');

interface TrailerModel {
  readonly code: number | null;
  readonly codeRaw: string;
  readonly counted: number;
  readonly creditFieldMilli: bigint | null;
  readonly debitFieldMilli: bigint | null;
  readonly debitMilli: bigint;
  readonly creditMilli: bigint;
  readonly countField: number | null;
  readonly creditRaw: string;
  readonly debitRaw: string;
  readonly countRaw: string;
  readonly newMilli: bigint | null;
  readonly oldMilli: bigint | null;
  readonly reliable: boolean;
  readonly trailerLine: number;
}

const isDigits = (value: string): boolean => /^[0-9]+$/.test(value);

const modelStatement = (lines: ReadonlyArray<string>, offset: number): TrailerModel => {
  let counted = 0;
  let debitMilli = 0n;
  let creditMilli = 0n;
  const seenMovements = new Set<string>();
  let reliable = true;
  let trailerLine = offset + lines.length;
  let countRaw = '';
  let debitRaw = '';
  let creditRaw = '';
  let codeRaw = '';
  let oldMilli: bigint | null = null;
  let newMilli: bigint | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const lineNumber = offset + index + 1;
    if (line.length !== 128) {
      if (line[0] === '2' && line[1] === '1') reliable = false;
      continue;
    }
    const type = line[0]!;
    if (type === '1' || type === '2' || type === '3' || type === '8') counted += 1;
    if (type === '1') {
      const amount = line.slice(43, 58);
      oldMilli = /^[0-9]{15}$/.test(amount) ? (line[42] === '1' ? -BigInt(amount) : BigInt(amount)) : null;
    }
    if (type === '8') {
      const amount = line.slice(42, 57);
      newMilli = /^[0-9]{15}$/.test(amount) ? (line[41] === '1' ? -BigInt(amount) : BigInt(amount)) : null;
    }
    if (type === '9') {
      trailerLine = lineNumber;
      countRaw = line.slice(16, 22);
      debitRaw = line.slice(22, 37);
      creditRaw = line.slice(37, 52);
      codeRaw = line.slice(127, 128);
    }
    if (type === '2' && line[1] === '1') {
      const seqOk = isDigits(line.slice(2, 6));
      const detailOk = isDigits(line.slice(6, 10));
      const sign = line[31]!;
      const amountRaw = line.slice(32, 47);
      const amountOk = /^[0-9]{15}$/.test(amountRaw);
      const commType = line[61]!;
      if (!seqOk || !detailOk || (sign !== '0' && sign !== '1') || !amountOk || (commType !== '0' && commType !== '1')) {
        reliable = false;
        continue;
      }
      const movementKey = `${line.slice(2, 6)}:${line.slice(6, 10)}`;
      if (seenMovements.has(movementKey)) continue;
      seenMovements.add(movementKey);
      if (line.slice(6, 10) === '0000') {
        if (sign === '1') debitMilli += BigInt(amountRaw);
        else creditMilli += BigInt(amountRaw);
      }
    }
  }
  return {
    code: isDigits(codeRaw) && codeRaw !== '' ? Number(codeRaw) : null,
    codeRaw,
    counted,
    countField: isDigits(countRaw) && countRaw !== '' ? Number(countRaw) : null,
    countRaw,
    creditFieldMilli: /^[0-9]{15}$/.test(creditRaw) ? BigInt(creditRaw) : null,
    creditMilli,
    creditRaw,
    debitFieldMilli: /^[0-9]{15}$/.test(debitRaw) ? BigInt(debitRaw) : null,
    debitMilli,
    debitRaw,
    newMilli,
    oldMilli,
    reliable,
    trailerLine,
  };
};

const formatMilli = (milli: bigint): string => (Number(milli) / 1000).toFixed(3);

const trailerMessagesFor = (model: TrailerModel, validateTrailer: boolean): Array<string> => {
  if (!validateTrailer) return [];
  const messages: Array<string> = [];
  const at = model.trailerLine;
  if (model.countField === null) {
    messages.push(`Line ${at} (record 9): field "record count" must contain digits only, got "${model.countRaw}".`);
  }
  if (model.debitFieldMilli === null) {
    messages.push(`Line ${at} (record 9): field "debit total" must be 15 digits (12 digits and 3 decimals), got "${model.debitRaw}".`);
  }
  if (model.creditFieldMilli === null) {
    messages.push(`Line ${at} (record 9): field "credit total" must be 15 digits (12 digits and 3 decimals), got "${model.creditRaw}".`);
  }
  if (model.code === null) {
    messages.push(`Line ${at} (record 9): field "multiple file code" must contain digits only, got "${model.codeRaw}".`);
  } else if (model.code !== 1 && model.code !== 2) {
    messages.push(`Line ${at} (record 9): field "multiple file code" must be 1 or 2, got "${model.codeRaw}".`);
  }
  if (model.countField !== null && model.countField !== model.counted) {
    messages.push(`Line ${at} (record 9): trailer reports ${model.countField} countable record(s), but the file contains ${model.counted}.`);
  }
  if (model.reliable && model.debitFieldMilli !== null && model.creditFieldMilli !== null) {
    if (model.debitFieldMilli !== model.debitMilli) {
      messages.push(
        `Line ${at} (record 9): trailer debit total is ${formatMilli(model.debitFieldMilli)}, but detail-0000 movements sum to ${formatMilli(model.debitMilli)}.`
      );
    }
    if (model.creditFieldMilli !== model.creditMilli) {
      messages.push(
        `Line ${at} (record 9): trailer credit total is ${formatMilli(model.creditFieldMilli)}, but detail-0000 movements sum to ${formatMilli(model.creditMilli)}.`
      );
    }
  }
  return messages;
};

const replaceAt = (line: string, pos1: number, text: string): string => line.slice(0, pos1 - 1) + text + line.slice(pos1 - 1 + text.length);

const writeTrailer = (
  lines: Array<string>,
  overrides: { code?: string; count?: number; creditMilli?: bigint; debitMilli?: bigint } = {}
): Array<string> => {
  const model = modelStatement(lines, 0);
  const out = [...lines];
  const idx = out.findLastIndex(line => line[0] === '9' && line.length === 128);
  if (idx === -1) return out;
  let trailer = out[idx]!;
  trailer = replaceAt(trailer, 17, String(overrides.count ?? model.counted).padStart(6, '0'));
  trailer = replaceAt(trailer, 23, (overrides.debitMilli ?? model.debitMilli).toString().padStart(15, '0'));
  trailer = replaceAt(trailer, 38, (overrides.creditMilli ?? model.creditMilli).toString().padStart(15, '0'));
  if (overrides.code !== undefined) trailer = replaceAt(trailer, 128, overrides.code);
  out[idx] = trailer;
  return out;
};

const withStatementNumber = (lines: ReadonlyArray<string>, statementNumber: string): Array<string> =>
  lines.map(line => {
    if (line[0] === '1') return replaceAt(line, 126, statementNumber);
    if (line[0] === '8') return replaceAt(line, 2, statementNumber);
    if (line.startsWith('21')) return replaceAt(line, 122, statementNumber);
    return line;
  });

interface TrailerCase {
  readonly name: string;
  readonly statements: ReadonlyArray<{ readonly lines: ReadonlyArray<string>; readonly ok: boolean }>;
  readonly validateTrailer: boolean;
}

const sample = fixtureLines('sample.coda');
const firstMovement = sample.findIndex(line => line.startsWith('21'));

const mutateMovement = (changes: ReadonlyArray<readonly [number, string]>): Array<string> =>
  sample.map((line, index) => (index === firstMovement ? changes.reduce((acc, [pos, text]) => replaceAt(acc, pos, text), line) : line));

const trailerCase = (name: string, lines: ReadonlyArray<string>, options: { ok?: boolean; validateTrailer?: boolean } = {}): TrailerCase => ({
  name,
  statements: [{ lines, ok: options.ok ?? true }],
  validateTrailer: options.validateTrailer ?? true,
});

const CASES: ReadonlyArray<TrailerCase> = [
  trailerCase('base', sample),
  trailerCase('amount-plus-one-stale', mutateMovement([[47, String(Number(sample[firstMovement]!.slice(46, 47)) + 1)]]), { ok: false }),
  trailerCase('amount-plus-one-rebuilt', writeTrailer(mutateMovement([[47, String(Number(sample[firstMovement]!.slice(46, 47)) + 1)]]))),
  trailerCase('sign-flip-stale', mutateMovement([[32, sample[firstMovement]![31] === '1' ? '0' : '1']]), { ok: false }),
  trailerCase('trailer-debit-plus-one', writeTrailer(sample, { debitMilli: 1_250_500n + 1n }), { ok: false }),
  trailerCase('trailer-credit-plus-one', writeTrailer(sample, { creditMilli: 250_000n + 1n }), { ok: false }),
  trailerCase('count-zero', writeTrailer(sample, { count: 0 }), { ok: false }),
  trailerCase('count-plus-one', writeTrailer(sample, { count: 10 }), { ok: false }),
  trailerCase('free-comm-removed-rebuilt', writeTrailer(sample.filter(line => line[0] !== '4'))),
  trailerCase(
    'free-comm-removed-count-minus-one',
    writeTrailer(
      sample.filter(line => line[0] !== '4'),
      { count: 8 }
    ),
    { ok: false }
  ),
  trailerCase('broken-amount', mutateMovement([[40, 'X']]), { ok: false }),
  trailerCase('broken-amount-count-zero', writeTrailer(mutateMovement([[40, 'X']]), { count: 0 }), { ok: false }),
  trailerCase('broken-sign', mutateMovement([[32, '9']]), { ok: false }),
  trailerCase('broken-seq', mutateMovement([[4, 'X']]), { ok: false }),
  trailerCase('broken-comm-type', mutateMovement([[62, '9']]), { ok: false }),
  trailerCase(
    'truncated-movement',
    sample.map((line, index) => (index === firstMovement ? line.slice(0, 127) : line)),
    { ok: false }
  ),
  trailerCase(
    'trailer-debit-field-x',
    (() => {
      const l = writeTrailer(sample, { creditMilli: 250_001n });
      l[l.length - 1] = replaceAt(l.at(-1)!, 30, 'X');
      return l;
    })(),
    { ok: false }
  ),
  trailerCase('detail-to-0001-rebuilt', writeTrailer(mutateMovement([[7, '0001']])), { ok: false }),
  trailerCase('max-amount-rebuilt', writeTrailer(mutateMovement([[33, '999999999999999']]))),
  trailerCase(
    'one-milli-rebuilt',
    writeTrailer(
      sample.map(line => (line.startsWith('21') && line.slice(6, 10) === '0000' ? replaceAt(replaceAt(line, 32, '1'), 33, '000000000000001') : line))
    )
  ),
  trailerCase('code-3', writeTrailer(sample, { code: '3' }), { ok: false }),
  trailerCase('code-0', writeTrailer(sample, { code: '0' }), { ok: false }),
  trailerCase('code-3-unvalidated', writeTrailer(sample, { code: '3' }), { validateTrailer: false }),
  trailerCase('wrong-count-unvalidated', writeTrailer(sample, { count: 0 }), { validateTrailer: false }),
  trailerCase(
    'unknown-record-type',
    sample.map((line, index) => (index === firstMovement ? replaceAt(line, 1, '7') : line)),
    { ok: false }
  ),
  trailerCase('code1-single', writeTrailer(sample, { code: '1' })),
  trailerCase('code1-single-unvalidated', writeTrailer(sample, { code: '1' }), { validateTrailer: false }),
  { name: 'code1-single-count-wrong', statements: [{ lines: writeTrailer(sample, { code: '1', count: 0 }), ok: false }], validateTrailer: true },
  {
    name: 'two-statements-code2-then-more',
    statements: [
      { lines: sample, ok: true },
      { lines: withStatementNumber(sample, '002'), ok: true },
    ],
    validateTrailer: true,
  },
  {
    name: 'two-statements-code1-then-code2',
    statements: [
      { lines: writeTrailer(sample, { code: '1' }), ok: true },
      { lines: withStatementNumber(sample, '002'), ok: true },
    ],
    validateTrailer: true,
  },
  { name: 'sample2-code1-alone', statements: [{ lines: fixtureLines('sample2.cod'), ok: false }], validateTrailer: true },
  { name: 'sample8-code1-alone', statements: [{ lines: fixtureLines('sample8.cod'), ok: true }], validateTrailer: true },
  {
    name: 'two-statements-second-count-wrong',
    statements: [
      { lines: writeTrailer(sample, { code: '1' }), ok: true },
      { lines: writeTrailer(withStatementNumber(sample, '002'), { count: 0 }), ok: false },
    ],
    validateTrailer: true,
  },
  trailerCase(
    'duplicate-21-rebuilt',
    writeTrailer(((): Array<string> => {
      const lines = [...sample];
      lines.splice(firstMovement + 3, 0, sample[firstMovement]!);
      return lines;
    })()),
    { ok: false }
  ),
  trailerCase(
    'duplicate-21-credit-rebuilt',
    writeTrailer(((): Array<string> => {
      const lines = [...sample];
      lines.splice(9, 0, sample[7]!);
      return lines;
    })()),
    { ok: false }
  ),
  trailerCase(
    'duplicate-21-detail1-rebuilt',
    writeTrailer(((): Array<string> => {
      const lines = fixtureLines('sample10.cod');
      lines.splice(7, 0, lines[4]!);
      return lines;
    })()),
    { ok: false }
  ),
];

interface CaseModel {
  readonly models: ReadonlyArray<TrailerModel>;
  readonly offsets: ReadonlyArray<number>;
}

const modelCase = (trailerCase: TrailerCase): CaseModel => {
  const models: Array<TrailerModel> = [];
  const offsets: Array<number> = [];
  let offset = 0;
  for (const statement of trailerCase.statements) {
    offsets.push(offset);
    models.push(modelStatement(statement.lines, offset));
    offset += statement.lines.length;
  }
  return { models, offsets };
};

const allTrailerMessages = (trailerCase: TrailerCase): ReadonlyArray<string> => {
  const { models } = modelCase(trailerCase);
  return models.flatMap(model => trailerMessagesFor(model, trailerCase.validateTrailer));
};

const multiFileMessagesFor = (trailerCase: TrailerCase): ReadonlyArray<string> => {
  if (!trailerCase.validateTrailer) return [];
  const { models, offsets } = modelCase(trailerCase);
  const messages: Array<string> = [];
  for (let index = 0; index < models.length; index += 1) {
    const statement = trailerCase.statements[index]!;
    if (!statement.ok) continue;
    const model = models[index]!;
    const next = trailerCase.statements[index + 1];
    if (model.code === 1 && next === undefined) {
      messages.push(`Line ${model.trailerLine} (record 9): trailer says another file follows, but no further statement was found.`);
    }
    if (model.code === 2 && next !== undefined) {
      messages.push(`Line ${offsets[index + 1]! + 1} (record 0): a new statement starts after a trailer with multiple file code 2 (last file).`);
    }
  }
  return messages;
};

const decodeMessages = (input: string, validateTrailer: boolean): ReadonlyArray<string> => {
  try {
    const result = decodeCodaResult(input, { validateTrailer });
    return Result.isSuccess(result) ? [] : result.failure.map(issue => formatIssue(issue as never));
  } catch {
    return ['threw'];
  }
};

const isTrailerMessage = (message: string): boolean =>
  message === 'threw' || message.includes('(record 9)') || message.includes('multiple file code 2 (last file)');

const observedTrailerMessages = (trailerCase: TrailerCase): ReadonlyArray<string> =>
  decodeMessages(trailerCase.statements.flatMap(statement => [...statement.lines]).join('\n'), trailerCase.validateTrailer).filter(isTrailerMessage);

const observedValueOf = (observations: ReadonlyArray<Observation>, checkpoint: string): unknown =>
  observations.find(observation => observation.checkpoint === checkpoint)?.value;

const totalsMessages = (messages: ReadonlyArray<string>): ReadonlyArray<string> =>
  messages.filter(message => message.includes('trailer debit total is') || message.includes('trailer credit total is'));

const countMessages = (messages: ReadonlyArray<string>): ReadonlyArray<string> => messages.filter(message => message.includes('countable record'));

oracleProperty({
  id: 'trailer-totals',
  law: {
    statement:
      'For every generated statement, trailer debit and credit total messages appear exactly when the written totals differ from the detail-0000 movement sums by sign, naming both amounts.',
    authority:
      'packages/effect-coda/src/parser.ts:499 totals compared in thousandths against detail-0000 sums; README.md:11 debit/credit totals validated. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: totals checks are skipped when a movement cannot be parsed.',
    limits:
      'Statements are generated from the bundled sample and rejected fixtures by mutation and trailer rebuild; other record shapes are covered by the existing spec.',
  },
  histories: { enumerated: CASES, states: ['totals-match', 'totals-mismatch'] },
  label: history => history.name,
  model: history => totalsMessages(allTrailerMessages(history)),
  reached: history => [totalsMessages(allTrailerMessages(history)).length === 0 ? 'totals-match' : 'totals-mismatch'],
  driver: (history, observe) => {
    observe('totals', totalsMessages(observedTrailerMessages(history)));
  },
  check: (_history, observations, expected) => differs('totals', 'trailer-totals', observedValueOf(observations, 'totals'), expected) ?? pass,
  calibrations: [
    {
      name: 'phantom-totals-error',
      law: 'trailer-totals',
      history: { enumerated: 0 },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'totals'
            ? { ...observation, value: ['Line 13 (record 9): trailer debit total is 0.000, but detail-0000 movements sum to 1.000.'] }
            : observation
        ),
    },
  ],
  owns: ['src/parser.ts#parseTrailer', 'src/parser.ts#validateTrailerTotals'],
});

oracleProperty({
  id: 'trailer-count',
  law: {
    statement:
      'For every generated statement, a trailer count message appears exactly when the written count differs from the countable records of types 1, 2, 3, and 8 at full length.',
    authority:
      'packages/effect-coda/src/parser.ts:63 the counted table; parser.ts:483 the count comparison. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: the reliability skip and multi-file suppression are intended.',
    limits: 'Counted records include records whose fields fail; wrong-length and unknown-type lines are excluded.',
  },
  histories: { enumerated: CASES, states: ['count-match', 'count-mismatch'] },
  label: history => history.name,
  model: history => countMessages(allTrailerMessages(history)),
  reached: history => [countMessages(allTrailerMessages(history)).length === 0 ? 'count-match' : 'count-mismatch'],
  driver: (history, observe) => {
    observe('count', countMessages(observedTrailerMessages(history)));
  },
  check: (_history, observations, expected) => differs('count', 'trailer-count', observedValueOf(observations, 'count'), expected) ?? pass,
  calibrations: [
    {
      name: 'phantom-count-error',
      law: 'trailer-count',
      history: { enumerated: 0 },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'count'
            ? { ...observation, value: ['Line 13 (record 9): trailer reports 0 countable record(s), but the file contains 9.'] }
            : observation
        ),
    },
  ],
  owns: ['src/parser.ts#parseTrailer', 'src/parser.ts#validateTrailerRecordCount'],
});

const RELIABILITY_NAMES = new Set([
  'base',
  'broken-amount',
  'broken-amount-count-zero',
  'broken-sign',
  'broken-seq',
  'broken-comm-type',
  'truncated-movement',
  'trailer-debit-field-x',
]);
const RELIABILITY_CASES = CASES.filter(trailerCase => RELIABILITY_NAMES.has(trailerCase.name));

oracleProperty({
  id: 'trailer-reliability',
  law: {
    statement:
      'For every reliability case, totals messages are absent when a 2.1 movement or trailer total field cannot be parsed, while count messages still report written-versus-actual counts.',
    authority:
      'packages/effect-coda/src/parser.ts:398 the reliability flag on unparseable movements; parser.ts:506 totals skipped when unreliable. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: the skip is intended.',
    limits: 'Reliability cases are the enumerated broken-movement shapes; other field failures follow the same parseMovement paths.',
  },
  histories: { enumerated: RELIABILITY_CASES, states: ['totals-checked', 'totals-skipped'] },
  label: history => history.name,
  model: history => ({ count: countMessages(allTrailerMessages(history)), totals: totalsMessages(allTrailerMessages(history)) }),
  reached: history => [modelCase(history).models.every(model => model.reliable) ? 'totals-checked' : 'totals-skipped'],
  driver: (history, observe) => {
    const messages = observedTrailerMessages(history);
    observe('reliability', { count: countMessages(messages), totals: totalsMessages(messages) });
  },
  check: (_history, observations, expected) =>
    differs('reliability', 'trailer-reliability', observedValueOf(observations, 'reliability'), expected) ?? pass,
  calibrations: [
    {
      name: 'totals-not-skipped',
      law: 'trailer-reliability',
      history: { enumerated: 1 },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'reliability'
            ? {
                ...observation,
                value: { count: [], totals: ['Line 13 (record 9): trailer debit total is 1250.500, but detail-0000 movements sum to 0.000.'] },
              }
            : observation
        ),
    },
  ],
  owns: ['src/parser.ts#parseMovement', 'src/parser.ts#parseRecord', 'src/parser.ts#validateTrailerTotals'],
});

const MULTI_NAMES = new Set([
  'code-3',
  'code-0',
  'code-3-unvalidated',
  'code1-single',
  'code1-single-unvalidated',
  'code1-single-count-wrong',
  'two-statements-code2-then-more',
  'two-statements-code1-then-code2',
  'sample2-code1-alone',
  'sample8-code1-alone',
  'two-statements-second-count-wrong',
]);
const MULTI_CASES = CASES.filter(trailerCase => MULTI_NAMES.has(trailerCase.name));

const codeMessagesFor = (trailerCase: TrailerCase): ReadonlyArray<string> => [
  ...allTrailerMessages(trailerCase).filter(message => message.includes('multiple file code')),
  ...multiFileMessagesFor(trailerCase),
];

oracleProperty({
  id: 'multiple-file-codes',
  law: {
    statement:
      'For every multi-statement case with trailer validation on, code field and value messages and cross-statement messages equal the model, with cross-statement checks applied only to statements that otherwise parse; with validation off, no code messages appear.',
    authority:
      'packages/effect-coda/src/parser.ts:471 codes must be 1 or 2; parser.ts:964 cross-statement checks skip failed statements. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-14: suppression on failed statements is intended.',
    limits: 'Cases cover codes 0, 1, 2, 3 and two-statement sequences from the bundled fixtures.',
  },
  histories: { enumerated: MULTI_CASES, states: ['codes-ok', 'codes-error'] },
  label: history => history.name,
  model: history => codeMessagesFor(history),
  reached: history => [codeMessagesFor(history).length === 0 ? 'codes-ok' : 'codes-error'],
  driver: (history, observe) => {
    const messages = observedTrailerMessages(history);
    observe(
      'codes',
      messages.filter(
        message =>
          message.includes('field "multiple file code"') ||
          message.includes('trailer says another file') ||
          message.includes('new statement starts after a trailer')
      )
    );
  },
  check: (_history, observations, expected) => differs('codes', 'multiple-file-codes', observedValueOf(observations, 'codes'), expected) ?? pass,
  calibrations: [
    {
      name: 'suppressed-code-error',
      law: 'multiple-file-codes',
      history: { enumerated: 3 },
      corrupt: trace => trace.map(observation => (observation.checkpoint === 'codes' ? { ...observation, value: [] } : observation)),
    },
  ],
  owns: ['src/parser.ts#validateMultipleFileCode', 'src/parser.ts#collectMultipleFileIssues', 'src/parser.ts#parseTrailer'],
});

interface TrailerFields {
  readonly creditTotal: number;
  readonly debitTotal: number;
  readonly multipleFileCode: number;
  readonly recordCount: number;
}

const modelTrailers = (trailerCase: TrailerCase): ReadonlyArray<TrailerFields> =>
  modelCase(trailerCase).models.map(model => ({
    creditTotal: model.creditFieldMilli === null ? 0 : Number(model.creditFieldMilli) / 1000,
    debitTotal: model.debitFieldMilli === null ? 0 : Number(model.debitFieldMilli) / 1000,
    multipleFileCode: model.code ?? 0,
    recordCount: model.countField ?? 0,
  }));

const modelOverallOk = (trailerCase: TrailerCase): boolean =>
  trailerCase.statements.every(statement => statement.ok) &&
  allTrailerMessages(trailerCase).length === 0 &&
  multiFileMessagesFor(trailerCase).length === 0 &&
  modelCase(trailerCase).models.every(
    model => model.newMilli === null || (model.oldMilli !== null && model.oldMilli + model.creditMilli - model.debitMilli === model.newMilli)
  );

oracleProperty({
  id: 'public-agreement',
  law: {
    statement:
      'For every generated case, the public CodaDocumentsFromString schema and decodeCodaResult agree on success, and on success their trailer fields equal the modeled written fields.',
    authority:
      'packages/effect-coda/src/from-string.ts:1 the decode-only Schema factory over the same parser; README.md:38 the schema honours the usual parse options.',
    limits: 'Agreement is judged on success and trailer fields; other document fields are covered by the existing spec.',
  },
  histories: { enumerated: CASES, states: ['agree-ok', 'agree-fail'] },
  label: history => history.name,
  model: history => {
    const ok = modelOverallOk(history);
    const trailers = ok ? modelTrailers(history) : [];
    return { internalOk: ok, internalTrailers: trailers, schemaOk: ok, schemaTrailers: trailers };
  },
  reached: history => [modelOverallOk(history) ? 'agree-ok' : 'agree-fail'],
  driver: (history, observe) => {
    const input = history.statements.flatMap(statement => [...statement.lines]).join('\n');
    let internalOk = false;
    let internalTrailers: ReadonlyArray<TrailerFields> = [];
    try {
      const internal = decodeCodaResult(input, { validateTrailer: history.validateTrailer });
      if (Result.isSuccess(internal)) {
        internalOk = true;
        internalTrailers = internal.success.map(doc => ({
          creditTotal: doc.trailer?.creditTotal ?? 0,
          debitTotal: doc.trailer?.debitTotal ?? 0,
          multipleFileCode: doc.trailer?.multipleFileCode ?? 0,
          recordCount: doc.trailer?.recordCount ?? 0,
        }));
      }
    } catch {
      observe('agreement', 'threw');
      return;
    }
    let schemaOk = true;
    let schemaTrailers: ReadonlyArray<TrailerFields> = [];
    try {
      const docs = Effect.runSync(Schema.decodeEffect(CodaDocumentsFromString({ validateTrailer: history.validateTrailer }))(input));
      schemaTrailers = docs.map(doc => ({
        creditTotal: doc.trailer?.creditTotal ?? 0,
        debitTotal: doc.trailer?.debitTotal ?? 0,
        multipleFileCode: doc.trailer?.multipleFileCode ?? 0,
        recordCount: doc.trailer?.recordCount ?? 0,
      }));
    } catch {
      schemaOk = false;
      schemaTrailers = [];
    }
    observe('agreement', { internalOk, internalTrailers, schemaOk, schemaTrailers });
  },
  check: (_history, observations, expected) => differs('agreement', 'public-agreement', observedValueOf(observations, 'agreement'), expected) ?? pass,
  calibrations: [
    {
      name: 'schema-disagrees',
      law: 'public-agreement',
      history: { enumerated: 0 },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'agreement'
            ? { ...observation, value: { internalOk: true, internalTrailers: [], schemaOk: false, schemaTrailers: [] } }
            : observation
        ),
    },
  ],
  owns: ['src/parser.ts#decodeCodaResult', 'src/from-string.ts#CodaDocumentsFromString'],
});

const structuredSample = fixtureLines('structured-127.coda');

const swapLines = (lines: ReadonlyArray<string>, first: number, second: number): Array<string> => {
  const out = [...lines];
  const held = out[first]!;
  out[first] = out[second]!;
  out[second] = held;
  return out;
};

const insertLineAt = (lines: ReadonlyArray<string>, index: number, line: string): Array<string> => [
  ...lines.slice(0, index),
  line,
  ...lines.slice(index),
];

const withDetailNumber = (line: string, detail: string): string => replaceAt(line, 7, detail);
const withArticleCode = (line: string, article: string): string => replaceAt(line, 2, article);

interface OrderingCase {
  readonly name: string;
  readonly lines: ReadonlyArray<string>;
}

const ORDERING_CASES: ReadonlyArray<OrderingCase> = [
  { name: 'base-sample', lines: sample },
  { name: 'base-structured', lines: structuredSample },
  { name: 'swap-23-before-22', lines: swapLines(structuredSample, 3, 4) },
  { name: 'duplicate-22', lines: writeTrailer(insertLineAt(sample, 9, sample[8]!)) },
  { name: 'duplicate-23', lines: writeTrailer(insertLineAt(structuredSample, 5, structuredSample[4]!)) },
  { name: 'duplicate-21', lines: writeTrailer(insertLineAt(sample, 5, sample[2]!)) },
  {
    name: 'information-detail-99',
    lines: sample.map((line, index) => (index === 5 ? withDetailNumber(line, '0099') : line)),
  },
  { name: 'duplicate-31', lines: writeTrailer(insertLineAt(sample, 7, sample[5]!)) },
  { name: 'information-33-before-32', lines: writeTrailer(insertLineAt(sample, 6, withArticleCode(sample[6]!, '3'))) },
  { name: 'duplicate-32', lines: writeTrailer(insertLineAt(sample, 7, sample[6]!)) },
  { name: 'duplicate-record-4', lines: insertLineAt(sample, 11, sample[10]!) },
  { name: 'swap-record-4-details', lines: swapLines(sample, 10, 11) },
  {
    name: 'fresh-information-detail',
    lines: sample.map((line, index) => (index === 5 || index === 6 ? withDetailNumber(line, '0001') : line)),
  },
  {
    name: 'duplicate-33',
    lines: writeTrailer(
      insertLineAt(insertLineAt(sample, 7, withArticleCode(sample[6]!, '3')), 8, withArticleCode(sample[6]!, '3'))
    ),
  },
  {
    name: 'information-without-movement',
    lines: sample.map((line, index) => (index === 5 || index === 6 ? replaceAt(line, 3, '0009') : line)),
  },
  {
    name: 'information-bad-comm-type',
    lines: sample.map((line, index) => (index === 5 ? replaceAt(line, 40, 'X') : line)),
  },
  {
    name: 'rejected-31-does-not-cascade',
    lines: writeTrailer(insertLineAt(insertLineAt(sample, 6, withDetailNumber(sample[5]!, '0099')), 7, withDetailNumber(sample[5]!, '0001'))),
  },
  {
    name: 'information-detail-below-highest-starter',
    lines: writeTrailer(
      insertLineAt(
        sample.map((line, index) => {
          if (index === 2 || index === 3 || index === 4) return withDetailNumber(line, '0005');
          if (index === 5) return withDetailNumber(line, '0003');
          return line;
        }),
        7,
        withDetailNumber(sample[5]!, '0004')
      )
    ),
  },
];

// Independent model of the continuation-ordering rules: a movement detail may be continued by at most one
// 2.2 followed by at most one 2.3, an information record by at most one 3.2 followed by at most one 3.3,
// movement and information starters may not repeat a sequence:detail key, a 3.1 detail must repeat a
// movement detail of its sequence or be the next starter detail, and record 4 details increase by one.
const orderingMessagesFor = (lines: ReadonlyArray<string>): Array<string> => {
  const messages: Array<string> = [];
  const movementKeys = new Set<string>();
  const movementSequences = new Set<number>();
  const movementContinuations = new Map<string, { saw2: boolean; saw3: boolean }>();
  const informationKeys = new Set<string>();
  const informationContinuations = new Map<string, { saw2: boolean; saw3: boolean }>();
  const highestStarterBySequence = new Map<number, number>();
  const lastFreeDetailBySequence = new Map<number, number>();

  const continuationsFor = (map: Map<string, { saw2: boolean; saw3: boolean }>, key: string): { saw2: boolean; saw3: boolean } => {
    const existing = map.get(key);
    if (existing !== undefined) return existing;
    const created = { saw2: false, saw3: false };
    map.set(key, created);
    return created;
  };
  const noteStarter = (sequence: number, detail: number): void => {
    const current = highestStarterBySequence.get(sequence);
    if (current === undefined || detail > current) highestStarterBySequence.set(sequence, detail);
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const lineNumber = index + 1;
    if (line.length !== 128) continue;
    const type = line[0]!;
    const article = line[1]!;
    const sequence = Number(line.slice(2, 6));
    const detail = Number(line.slice(6, 10));
    const key = `${sequence}:${detail}`;

    if (type === '2' && article === '1') {
      if (movementKeys.has(key)) {
        messages.push(`Line ${lineNumber} (record 2.1): duplicate movement record 2.1 with sequence number ${sequence} and detail number ${detail}.`);
      } else {
        movementKeys.add(key);
        movementSequences.add(sequence);
        noteStarter(sequence, detail);
      }
    } else if (type === '2' && (article === '2' || article === '3')) {
      const recordType = `2.${article}`;
      if (!movementKeys.has(key)) {
        messages.push(
          `Line ${lineNumber} (record ${recordType}): no movement record 2.1 with sequence number ${sequence} and detail number ${detail} precedes this record.`
        );
        continue;
      }
      const continuations = continuationsFor(movementContinuations, key);
      if (article === '2') {
        if (continuations.saw2) {
          messages.push(
            `Line ${lineNumber} (record ${recordType}): duplicate record 2.2 for movement with sequence number ${sequence} and detail number ${detail}.`
          );
        } else continuations.saw2 = true;
      } else if (continuations.saw3) {
        messages.push(
          `Line ${lineNumber} (record ${recordType}): duplicate record 2.3 for movement with sequence number ${sequence} and detail number ${detail}.`
        );
      } else if (!continuations.saw2) {
        messages.push(
          `Line ${lineNumber} (record ${recordType}): record 2.3 for movement with sequence number ${sequence} and detail number ${detail} must follow record 2.2.`
        );
      } else continuations.saw3 = true;
    } else if (type === '3' && article === '1') {
      if (informationKeys.has(key)) {
        messages.push(
          `Line ${lineNumber} (record 3.1): duplicate information record 3.1 with sequence number ${sequence} and detail number ${detail}.`
        );
        continue;
      }
      const highest = highestStarterBySequence.get(sequence);
      const isNextStarter = highest !== undefined && highest + 1 === detail;
      if (!movementSequences.has(sequence)) {
        messages.push(
          `Line ${lineNumber} (record 3.1): no movement record 2.1 with sequence number ${sequence} and detail number ${detail} precedes this information record.`
        );
      } else if (!movementKeys.has(key) && !isNextStarter) {
        messages.push(
          `Line ${lineNumber} (record 3.1): information record 3.1 with sequence number ${sequence} and detail number ${detail} matches no movement record 2.1 detail and is not the next detail number ${
            highest === undefined ? detail : highest + 1
          } for that sequence.`
        );
      } else {
        informationKeys.add(key);
        noteStarter(sequence, detail);
        if (line[39] === '0' || line[39] === '1') informationContinuations.set(key, { saw2: false, saw3: false });
      }
    } else if (type === '3' && (article === '2' || article === '3')) {
      const recordType = `3.${article}`;
      const continuations = informationContinuations.get(key);
      if (continuations === undefined) {
        messages.push(
          `Line ${lineNumber} (record ${recordType}): no information record 3.1 with sequence number ${sequence} and detail number ${detail} precedes this continuation record.`
        );
        continue;
      }
      if (article === '2') {
        if (continuations.saw2) {
          messages.push(
            `Line ${lineNumber} (record ${recordType}): duplicate record 3.2 for information record with sequence number ${sequence} and detail number ${detail}.`
          );
        } else continuations.saw2 = true;
      } else if (continuations.saw3) {
        messages.push(
          `Line ${lineNumber} (record ${recordType}): duplicate record 3.3 for information record with sequence number ${sequence} and detail number ${detail}.`
        );
      } else if (!continuations.saw2) {
        messages.push(
          `Line ${lineNumber} (record ${recordType}): record 3.3 for information record with sequence number ${sequence} and detail number ${detail} must follow record 3.2.`
        );
      } else continuations.saw3 = true;
    } else if (type === '4') {
      const last = lastFreeDetailBySequence.get(sequence);
      if (last !== undefined && detail !== last + 1) {
        messages.push(
          detail <= last
            ? `Line ${lineNumber} (record 4): duplicate or out-of-order free communication record 4 with sequence number ${sequence} and detail number ${detail}; expected detail number ${last + 1}.`
            : `Line ${lineNumber} (record 4): out-of-order free communication record 4 with sequence number ${sequence} and detail number ${detail}; expected detail number ${last + 1}.`
        );
      } else {
        lastFreeDetailBySequence.set(sequence, detail);
      }
    }
  }
  return messages;
};

const isOrderingMessage = (message: string): boolean =>
  message === 'threw' ||
  message.includes('duplicate movement record 2.1') ||
  message.includes('duplicate record 2.2') ||
  message.includes('duplicate record 2.3') ||
  message.includes('must follow record 2.2') ||
  message.includes('duplicate information record 3.1') ||
  message.includes('matches no movement record 2.1') ||
  message.includes('no movement record 2.1 with') ||
  message.includes('duplicate record 3.2') ||
  message.includes('duplicate record 3.3') ||
  message.includes('must follow record 3.2') ||
  message.includes('no information record 3.1') ||
  message.includes('free communication record 4 with sequence number');

oracleProperty({
  id: 'continuation-ordering',
  law: {
    statement:
      'For every generated statement, continuation ordering and duplicate messages appear exactly when a 2.2/2.3 or 3.2/3.3 record repeats or precedes its predecessor, a 2.1 or 3.1 starter repeats its sequence:detail key, a 3.1 detail matches no movement detail and is not the next starter detail, or a record 4 detail does not increase by one.',
    authority:
      'GitHub issue Endevops/effect#9 (continuation ordering and duplicates in effect-coda); Febelfin CODA standard section 6: detail numbers increase by one for each record 2.1 and 3.1 of a sequence. Decision by Floryan Simar (GitHub TheYoxy), 2026-12-16: ordering violations are located SchemaIssue values, collected like other record errors.',
    limits:
      'Cases are mutations of the bundled sample and structured-127 fixtures; continuation records for a movement with no preceding 2.1 and wrap-around past detail 9999 are outside these histories.',
  },
  histories: { enumerated: ORDERING_CASES, states: ['ordered-ok', 'ordering-error'] },
  label: history => history.name,
  model: history => orderingMessagesFor(history.lines),
  reached: history => [orderingMessagesFor(history.lines).length === 0 ? 'ordered-ok' : 'ordering-error'],
  driver: (history, observe) => {
    const messages = decodeMessages(history.lines.join('\n'), true).filter(isOrderingMessage);
    observe('ordering', messages);
  },
  check: (_history, observations, expected) => differs('ordering', 'continuation-ordering', observedValueOf(observations, 'ordering'), expected) ?? pass,
  calibrations: [
    {
      name: 'missed-duplicate',
      law: 'continuation-ordering',
      history: { enumerated: 3 },
      corrupt: trace => trace.map(observation => (observation.checkpoint === 'ordering' ? { ...observation, value: [] } : observation)),
    },
  ],
  owns: [
    'src/parser.ts#handleMovement',
    'src/parser.ts#addMovement',
    'src/parser.ts#extendMovement',
    'src/parser.ts#handleInformation',
    'src/parser.ts#addInformation',
    'src/parser.ts#extendInformation',
    'src/parser.ts#handleFreeCommunication',
  ],
});
