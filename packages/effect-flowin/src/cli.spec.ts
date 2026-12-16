import * as NodeServices from '@effect/platform-node/NodeServices';
import { assert, beforeAll, describe, expect, it, layer } from '@effect/vitest';
import * as Arr from 'effect/Array';
import * as ByteSize from 'effect/ByteSize';
import * as Command from 'effect/cli/Command';
import * as ConfigProvider from 'effect/ConfigProvider';
import * as Effect from 'effect/Effect';
import * as FileSystem from 'effect/FileSystem';
import * as Layer from 'effect/Layer';
import * as Option from 'effect/Option';
import * as PlatformError from 'effect/PlatformError';
import * as Predicate from 'effect/Predicate';
import * as Redacted from 'effect/Redacted';
import * as Result from 'effect/Result';
import * as Sink from 'effect/Sink';
import * as Stdio from 'effect/Stdio';
import * as Str from 'effect/String';
import * as TestConsole from 'effect/testing/TestConsole';
import { createFsFromVolume, Volume } from 'memfs';
import { createSign, generateKeyPairSync, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

import { cli } from './cli.ts';
import * as Flowin from './index.ts';

// node:crypto can mint a keypair but has no certificate builder, so the self-signed certificate these
// tests present is DER-encoded by hand and signed with the generated key. The pair is generated in
// `beforeAll` instead of committing a PEM block a secret scanner would flag forever; it only has to
// be a parseable pair that reaches a closed local port (and the ca reuses the cert).
const derLength = (length: number): Buffer => {
  if (length < 0x80) return Buffer.from([length]);
  const bytes: Array<number> = [];
  let rest = length;
  while (rest > 0) {
    bytes.unshift(rest & 0xff);
    rest >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
};
const der = (tag: number, content: Buffer): Buffer => Buffer.concat([Buffer.from([tag]), derLength(content.length), content]);
const derSequence = (...parts: Array<Buffer>): Buffer => der(0x30, Buffer.concat(parts));
const derSet = (...parts: Array<Buffer>): Buffer => der(0x31, Buffer.concat(parts));
const derOid = (bytes: ReadonlyArray<number>): Buffer => der(0x06, Buffer.from(bytes));
const derInteger = (bytes: Buffer): Buffer => der(0x02, bytes[0]! >= 0x80 ? Buffer.concat([Buffer.from([0]), bytes]) : bytes);
const derTime = (date: Date): Buffer => {
  const pad = (value: number): string => Str.padStart(2, '0')(String(value));
  const year = date.getUTCFullYear();
  // UTCTime year digits wrap at 2050, so encode years from 2050 on as GeneralizedTime.
  const text = `${year >= 2050 ? String(year) : pad(year % 100)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
  return der(year >= 2050 ? 0x18 : 0x17, Buffer.from(text, 'ascii'));
};

const generateTestKeypair = (): { readonly certPem: string; readonly keyPem: string } => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const keyPem = privateKey.export({ format: 'pem', type: 'pkcs8' });
  const sha256WithRsaEncryption = derSequence(derOid([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b]), Buffer.from([0x05, 0x00]));
  const name = derSequence(derSet(derSequence(derOid([0x55, 0x04, 0x03]), der(0x0c, Buffer.from('flowin.test', 'utf8')))));
  // oxlint-disable-next-line effecttsgo/global-date -- a test fixture validity window is plain UTC calendar fields; no Clock needed
  const now = Date.now();
  // oxlint-disable-next-line effecttsgo/global-date -- DER validity time fields come from plain Dates; see above
  const validity = derSequence(derTime(new Date(now - 60_000)), derTime(new Date(now + 10 * 365.25 * 24 * 3600 * 1000)));
  const basicConstraints = derSequence(derOid([0x55, 0x1d, 0x13]), der(0x04, derSequence(der(0x01, Buffer.from([0xff])))));
  const tbs = derSequence(
    der(0xa0, derInteger(Buffer.from([2]))),
    derInteger(randomBytes(16)),
    sha256WithRsaEncryption,
    name,
    validity,
    name,
    publicKey.export({ format: 'der', type: 'spki' }),
    der(0xa3, derSequence(basicConstraints))
  );
  const signer = createSign('RSA-SHA256');
  signer.update(tbs);
  const certificate = derSequence(tbs, sha256WithRsaEncryption, der(0x03, Buffer.concat([Buffer.from([0]), signer.sign(privateKey)])));
  const base64 = certificate.toString('base64');
  const lines: Array<string> = [];
  for (let offset = 0; offset < base64.length; offset += 64) lines.push(Str.slice(offset, offset + 64)(base64));
  const certPem = `-----BEGIN CERTIFICATE-----\n${Arr.join('\n')(lines)}\n-----END CERTIFICATE-----`;
  return { certPem, keyPem };
};

let certPem = '';
let keyPem = '';

// The --cert-file and secret-file flags read through the FileSystem service, so the fixtures live in a memfs volume, never on disk. The secret
// files end in a newline, as `echo secret > file` writes them; the CLI trims it. The cert/key files are written by `beforeAll` below.
const memFs = createFsFromVolume(Volume.fromJSON({ '/client-secret.txt': 'file-secret\n', '/passphrase.txt': 'file-passphrase\n' }));
const certFile = '/cert.pem';
const keyFile = '/key.pem';

const isConfigError = Predicate.isTagged('ConfigError');

const memFileSystem = FileSystem.makeNoop({
  exists: path => Effect.sync(() => memFs.existsSync(path)),
  readFileString: path =>
    Effect.try({
      try: () => String(memFs.readFileSync(path, 'utf8')),
      catch: cause => PlatformError.badArgument({ module: 'FileSystem', method: 'readFileString', cause }),
    }),
  stat: path =>
    Effect.try({
      try: () => {
        const stats = memFs.statSync(path);
        const type: FileSystem.File.Type = stats.isFile() ? 'File' : stats.isDirectory() ? 'Directory' : 'Unknown';
        const info: FileSystem.File.Info = {
          type,
          mtime: Option.some(stats.mtime),
          atime: Option.some(stats.atime),
          birthtime: Option.some(stats.birthtime),
          dev: BigInt(stats.dev),
          ino: Option.some(BigInt(stats.ino)),
          mode: stats.mode,
          nlink: Option.some(BigInt(stats.nlink)),
          uid: Option.some(stats.uid),
          gid: Option.some(stats.gid),
          rdev: Option.some(BigInt(stats.rdev)),
          size: ByteSize.fromInputUnsafe(stats.size),
          blksize: Option.some(ByteSize.fromInputUnsafe(stats.blksize)),
          blocks: Option.some(BigInt(stats.blocks)),
        };
        return info;
      },
      catch: cause => PlatformError.badArgument({ module: 'FileSystem', method: 'stat', cause }),
    }),
});

const MemFileSystem = Layer.succeed(FileSystem.FileSystem, memFileSystem);

let envConfig: Record<string, string> = {};

const runCli = (args: ReadonlyArray<string>, envRecord: Record<string, string> = {}) =>
  Command.runWith(cli, { version: '1.2.0' })(args).pipe(
    Effect.provide([
      NodeServices.layer,
      Stdio.layerTest({}),
      MemFileSystem,
      TestConsole.layer,
      Layer.succeed(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(envRecord)),
    ])
  );

describe('effect-flowin cli', () => {
  beforeAll(() => {
    const keypair = generateTestKeypair();
    certPem = keypair.certPem;
    keyPem = keypair.keyPem;
    memFs.writeFileSync(certFile, certPem);
    memFs.writeFileSync(keyFile, keyPem);
    envConfig = {
      FLOWIN_BASE_URL: 'http://127.0.0.1:9',
      FLOWIN_CERT: certPem,
      FLOWIN_CERT_CA: certPem,
      FLOWIN_CERT_KEY: keyPem,
      FLOWIN_CLIENT_ID: 'env-id',
      FLOWIN_CLIENT_SECRET: 'env-secret',
    };
  });

  layer(NodeServices.layer)(it => {
    it.effect.each([
      ['--help'],
      ['suppliers', '--help'],
      ['peppol', 'inbound-documents', '--help'],
      ['reporting', 'b2b-transactions', 'get', '--help'],
      ['--version'],
    ])('shows root, group and leaf help and the version without any credentials (%j)', args =>
      Effect.gen(function* () {
        const result = yield* runCli(args).pipe(Effect.result);
        assert(Result.isSuccess(result));
      })
    );

    it.effect('fails with ConfigError naming the missing FLOWIN_* variables when neither env nor flags supply them', () =>
      Effect.gen(function* () {
        const result = yield* runCli(['suppliers', 'list'], { FLOWIN_CLIENT_ID: 'env-id', FLOWIN_CLIENT_SECRET: 'env-secret' }).pipe(Effect.result);
        assert(Result.isFailure(result));
        assert(isConfigError(result.failure));
        expect(result.failure.message).toEqual(expect.stringContaining('FLOWIN_CERT'));
      })
    );
  });

  it.live('a flag supplied set of credentials reaches the token endpoint', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        runCli([
          'suppliers',
          'list',
          '--client-id',
          'flag-id',
          '--client-secret',
          'flag-secret',
          '--base-url',
          'http://127.0.0.1:9',
          '--cert-file',
          certFile,
          '--cert-key-file',
          keyFile,
          '--ca-file',
          certFile,
        ])
      );
      expect(error).toMatchObject({ _tag: 'FlowinTokenRequestNetworkError' });
    })
  );

  it.live('falls back to the env credentials when no flags are passed', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(runCli(['suppliers', 'list'], envConfig));
      expect(error).toMatchObject({ _tag: 'FlowinTokenRequestNetworkError' });
    })
  );

  it.live('--base-url overrides FLOWIN_BASE_URL', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(runCli(['suppliers', 'list', '--base-url', 'http://127.0.0.1:8'], envConfig));
      expect(error).toMatchObject({ _tag: 'FlowinTokenRequestNetworkError', message: expect.stringContaining('127.0.0.1:8') });
    })
  );

  // A local token endpoint that captures the Authorization header and rejects, so a test can see which secret was sent.
  interface CapturedTokenServer {
    readonly authorization: Array<string | undefined>;
    readonly tokenUrl: string;
    readonly close: Effect.Effect<void>;
  }

  const capturingTokenServer = Effect.acquireRelease(
    Effect.callback<CapturedTokenServer>(resume => {
      const authorization: Array<string | undefined> = [];
      const server = createServer((request, response) => {
        authorization.push(request.headers['authorization']);
        response.writeHead(401, { 'content-type': 'application/json' });
        response.end('{"error":"invalid_client"}');
      });
      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        if (address === null || typeof address === 'string') {
          resume(Effect.die(new Error('token server has no port')));
          return;
        }
        resume(
          Effect.succeed({
            authorization,
            tokenUrl: `http://127.0.0.1:${address.port}/oauth2/token`,
            close: Effect.callback<void>(done => {
              server.close(() => {
                done(Effect.void);
              });
            }),
          })
        );
      });
    }),
    server => server.close
  );

  const secretFrom = (header: Option.Option<string>, clientId: string) => {
    const value = header.pipe(
      Option.getOrElse(() => {
        throw new Error('no Authorization header captured');
      })
    );
    expect(Str.startsWith('Basic ')(value)).toBe(true);
    const decoded = Buffer.from(Str.slice('Basic '.length)(value), 'base64').toString('utf8');
    expect(Str.startsWith(`${clientId}:`)(decoded)).toBe(true);
    return Str.slice(clientId.length + 1)(decoded);
  };

  it.live('--client-secret-file overrides FLOWIN_CLIENT_SECRET and --client-secret, trimming the file newline', () =>
    Effect.gen(function* () {
      const server = yield* capturingTokenServer;
      const error = yield* Effect.flip(
        runCli(
          [
            'suppliers',
            'list',
            '--client-id',
            'flag-id',
            '--client-secret',
            'argv-secret',
            '--client-secret-file',
            '/client-secret.txt',
            '--token-url',
            server.tokenUrl,
            '--cert-file',
            certFile,
            '--cert-key-file',
            keyFile,
            '--ca-file',
            certFile,
          ],
          envConfig
        )
      );
      expect(error).toMatchObject({ _tag: 'FlowinTokenRequestRejected' });
      expect(secretFrom(Option.fromUndefinedOr(server.authorization[0]), 'flag-id')).toBe('file-secret');
    })
  );

  it.live('falls back to --client-secret when no secret file is passed, and accepts --cert-passphrase-file', () =>
    Effect.gen(function* () {
      const server = yield* capturingTokenServer;
      const error = yield* Effect.flip(
        runCli(
          [
            'suppliers',
            'list',
            '--client-id',
            'flag-id',
            '--client-secret',
            'argv-secret',
            '--cert-passphrase-file',
            '/passphrase.txt',
            '--token-url',
            server.tokenUrl,
            '--cert-file',
            certFile,
            '--cert-key-file',
            keyFile,
            '--ca-file',
            certFile,
          ],
          envConfig
        )
      );
      expect(error).toMatchObject({ _tag: 'FlowinTokenRequestRejected' });
      expect(secretFrom(Option.fromUndefinedOr(server.authorization[0]), 'flag-id')).toBe('argv-secret');
    })
  );

  it.live('prints a failure on stderr as JSON with its cause chain and no credentials', () =>
    Effect.gen(function* () {
      const lines: Array<string> = [];
      const stderr = () =>
        Sink.forEach((chunk: string | Uint8Array) =>
          Effect.sync(() => {
            lines.push(typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk));
          })
        );
      const result = yield* Command.runWith(cli, { version: '1.2.0' })(['suppliers', 'list']).pipe(
        Effect.result,
        Effect.provide([
          NodeServices.layer,
          Stdio.layerTest({ stderr }),
          MemFileSystem,
          TestConsole.layer,
          Layer.succeed(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord({ ...envConfig, OPENCODE_SESSION_ID: 'test' })),
        ])
      );
      assert(Result.isFailure(result));
      expect(lines).toHaveLength(1);
      const output = String(lines[0]);
      expect(output).toEqual(expect.stringContaining('"FlowinTokenRequestNetworkError"'));
      expect(output).toEqual(expect.stringContaining('"code": "ECONNREFUSED"'));
      expect(output).toEqual(expect.stringContaining('"url": "http://127.0.0.1:9/oauth2/token"'));
      expect(output).not.toEqual(expect.stringContaining('env-secret'));
      expect(output).not.toEqual(expect.stringContaining('authorization'));
    })
  );

  it.effect('resolveCredentialsConfig prefers overrides over the env, field by field', () =>
    Effect.gen(function* () {
      const config = yield* Flowin.resolveCredentialsConfig({ apiBaseUrl: 'https://flag.example/einvoicing', clientId: 'flag-id' }).pipe(
        Effect.provide(Layer.succeed(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(envConfig)))
      );
      expect(config.clientId).toBe('flag-id');
      expect(config.apiBaseUrl).toBe('https://flag.example/einvoicing');
      expect(Redacted.value(config.clientSecret)).toBe('env-secret');
      expect(Redacted.value(config.cert)).toBe(certPem);

      const error = yield* Effect.flip(
        Flowin.resolveCredentialsConfig({}).pipe(
          Effect.provide(
            Layer.succeed(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromEnvRecord({ FLOWIN_CLIENT_ID: 'env-id', FLOWIN_CLIENT_SECRET: 'env-secret' })
            )
          )
        )
      );
      expect(error).toMatchObject({ _tag: 'ConfigError', message: expect.stringContaining('FLOWIN_CERT') });
    })
  );
});
