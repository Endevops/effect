import * as NodeServices from '@effect/platform-node/NodeServices';
import { describe, expect, it } from '@effect/vitest';
import * as Arr from 'effect/Array';
import * as Command from 'effect/cli/Command';
import * as Effect from 'effect/Effect';
import * as ChildProcess from 'effect/process/ChildProcess';
import * as ChildProcessSpawner from 'effect/process/ChildProcessSpawner';
import * as Record from 'effect/Record';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as Stdio from 'effect/Stdio';
import * as Stream from 'effect/Stream';
import * as TestConsole from 'effect/testing/TestConsole';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { bicCommand } from './commands/bic.ts';
import { ibanCommand } from './commands/iban.ts';

const cli = Command.make('iban').pipe(Command.withSubcommands([ibanCommand, bicCommand]));

interface CliRun {
  readonly errors: ReadonlyArray<string>;
  readonly logs: ReadonlyArray<string>;
  readonly ok: boolean;
}

const runCli = Effect.fnUntraced(
  function* (args: ReadonlyArray<string>) {
    const result = yield* Command.runWith(cli, { version: 'test' })(args).pipe(Effect.result);
    const logs = yield* TestConsole.logLines;
    const errors = yield* TestConsole.errorLines;
    return { errors: Arr.map(errors, value => String(value)), logs: Arr.map(logs, value => String(value)), ok: Result.isSuccess(result) };
  },
  Effect.provide([NodeServices.layer, Stdio.layerTest({}), TestConsole.layer])
);

const readJsonLog = Schema.decodeEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)));
const jsonLog = (run: CliRun) => readJsonLog(run.logs.at(-1) ?? '{}');

const distCli = fileURLToPath(new URL('../dist/cli.mjs', import.meta.url));

const runDistCli = Effect.fn(
  function* (args: ReadonlyArray<string>) {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const handle = yield* spawner.spawn(ChildProcess.make(process.execPath, [distCli, ...args], { stderr: 'ignore' }));
    const [stdout, status] = yield* Effect.all([handle.stdout.pipe(Stream.decodeText, Stream.mkString), handle.exitCode] as const, {
      concurrency: 'unbounded',
    });
    return { status, stdout };
  },
  Effect.scoped,
  Effect.provide(NodeServices.layer)
);

describe('CLI', () => {
  it.effect('iban validate succeeds for a valid IBAN', () =>
    Effect.gen(function* () {
      const run = yield* runCli(['iban', 'validate', 'NL91ABNA0417164300']);
      expect(run.ok).toBe(true);
      expect(yield* jsonLog(run)).toEqual({ valid: true, issue: null });
    })
  );

  it.effect('iban validate fails (non-zero) for an invalid IBAN', () =>
    Effect.gen(function* () {
      const run = yield* runCli(['iban', 'validate', 'NL91ABNA0517164300']);
      expect(run.ok).toBe(false);
      expect(yield* jsonLog(run)).toMatchObject({ valid: false });
      expect(String(yield* jsonLog(run).pipe(Effect.map(result => Record.get(result, 'issue'))))).toContain('Wrong IBAN checksum');
    })
  );

  it.effect('iban extract prints plain JSON values', () =>
    Effect.gen(function* () {
      const run = yield* runCli(['iban', 'extract', 'NL91 ABNA 0417 1643 00']);
      expect(run.ok).toBe(true);
      expect(yield* jsonLog(run)).toEqual({
        iban: 'NL91ABNA0417164300',
        bban: 'ABNA0417164300',
        countryCode: 'NL',
        accountNumber: '0417164300',
        branchIdentifier: null,
        bankIdentifier: 'ABNA',
        valid: true,
      });
      expect(Arr.join('\n')(run.logs)).not.toContain('_tag');
    })
  );

  it.effect('iban extract fails (non-zero) for an invalid IBAN, with plain JSON', () =>
    Effect.gen(function* () {
      const run = yield* runCli(['iban', 'extract', 'NL91ABNA0517164300']);
      expect(run.ok).toBe(false);
      expect(yield* jsonLog(run)).toEqual({
        iban: 'NL91ABNA0517164300',
        bban: null,
        countryCode: null,
        accountNumber: null,
        branchIdentifier: null,
        bankIdentifier: null,
        valid: false,
      });
    })
  );

  it.effect('iban compose prints the IBAN on success and fails on an unknown country', () =>
    Effect.gen(function* () {
      const ok = yield* runCli(['iban', 'compose', '--country', 'NL', '--bban', 'ABNA0417164300']);
      expect(ok.ok).toBe(true);
      expect(ok.logs).toContain('NL91ABNA0417164300');

      const bad = yield* runCli(['iban', 'compose', '--country', 'ZZ', '--bban', 'ABNA0417164300']);
      expect(bad.ok).toBe(false);
      expect(Arr.join('\n')(bad.errors)).toContain('invalid country code or BBAN');
    })
  );

  it.effect('iban parse prints plain JSON and fails for an invalid IBAN', () =>
    Effect.gen(function* () {
      const ok = yield* runCli(['iban', 'parse', 'NL91ABNA0417164300']);
      expect(ok.ok).toBe(true);
      expect(yield* jsonLog(ok)).toEqual({
        value: 'NL91ABNA0417164300',
        countryCode: 'NL',
        checkDigits: '91',
        bban: 'ABNA0417164300',
        accountNumber: '0417164300',
        bankIdentifier: 'ABNA',
        branchIdentifier: null,
      });

      const bad = yield* runCli(['iban', 'parse', 'NL91ABNA0517164300']);
      expect(bad.ok).toBe(false);
    })
  );

  it.effect('bic validate fails (non-zero) for an invalid BIC', () =>
    Effect.gen(function* () {
      const ok = yield* runCli(['bic', 'validate', 'ABNANL2A']);
      expect(ok.ok).toBe(true);
      expect(yield* jsonLog(ok)).toEqual({ valid: true, issue: null });

      const bad = yield* runCli(['bic', 'validate', 'ABNAXX2A']);
      expect(bad.ok).toBe(false);
      expect(yield* jsonLog(bad)).toMatchObject({ valid: false });
    })
  );

  it.effect('bic extract prints plain JSON, normalizes lowercase, and has no parse duplicate', () =>
    Effect.gen(function* () {
      const run = yield* runCli(['bic', 'extract', 'dnbanokk']);
      expect(run.ok).toBe(true);
      expect(yield* jsonLog(run)).toEqual({
        value: 'DNBANOKK',
        bankCode: 'DNBA',
        countryCode: 'NO',
        locationCode: 'KK',
        branchCode: null,
        testBIC: false,
      });
      expect(Arr.join('\n')(run.logs)).not.toContain('_tag');

      const bad = yield* runCli(['bic', 'extract', 'ABN7NL2A']);
      expect(bad.ok).toBe(false);

      const duplicate = yield* runCli(['bic', 'parse', 'ABNANL2A']);
      expect(duplicate.ok).toBe(false);
    })
  );

  // The built entry point is what users run; CI builds before testing, so this skips only on
  // unbuilt local checkouts.
  it.effect.skipIf(!existsSync(distCli))('built dist/cli.mjs exits 0 with plain JSON and 1 on an invalid IBAN', () =>
    Effect.gen(function* () {
      const valid = yield* runDistCli(['iban', 'validate', 'NL91ABNA0417164300']);
      expect(valid.status).toBe(0);
      expect(yield* jsonLog({ errors: [], logs: [valid.stdout], ok: true })).toEqual({ valid: true, issue: null });

      const invalid = yield* runDistCli(['iban', 'validate', 'NL91ABNA0517164300']);
      expect(invalid.status).toBe(1);
      expect(invalid.stdout).toContain('"valid": false');
    })
  );
});
