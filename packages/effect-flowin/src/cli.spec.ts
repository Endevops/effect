import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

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
import { createServer as createHttpsServer } from 'node:https';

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

// A separate self-signed pair with an IP SAN, so the passphrase test can run its token endpoint over TLS on 127.0.0.1; `ipEncryptedKeyPem` is
// `ipKeyPem` encrypted under `file-passphrase`.
const ipCertPem = `-----BEGIN CERTIFICATE-----
MIIC+TCCAeGgAwIBAgIUCLEPOw0VKH9rCVd3b3PPXC7rfgQwDQYJKoZIhvcNAQEL
BQAwFDESMBAGA1UEAwwJMTI3LjAuMC4xMB4XDTI2MTIxNjA1MDEwNFoXDTM2MTIx
MzA1MDEwNFowFDESMBAGA1UEAwwJMTI3LjAuMC4xMIIBIjANBgkqhkiG9w0BAQEF
AAOCAQ8AMIIBCgKCAQEA6OGQ//lKh3NJWXimMK52lktZRPzg6CIu0oRZV39GM2N8
zsiIi9bTI0eKHN2MKWcHgo4hW3lTy6wJ1hNwkDc6neD3VWwQoSC3f7YqeKrjyevq
fb2n3EmQPyAvxM+uEIOITSbwmr2kSnxpxA4LBmHUmDD6YtTjfLuDF9e19dJG3mIf
pJY6J5Kc1dEG0/N0cZ2BTPQloA0mcCYc2iF2tYeZXGvKBV6WUlmPQa/iZgRxj1CV
GQ2BQaMK0ZZJswYoeMBDzLaiNzzvz/ioa4drY4Wy3srq+J5QyQCcMx0skajprTxx
XePjUawOlZV2/lG8G8Czt5uDZZH8wMNM2Vx9ljeskQIDAQABo0MwQTAdBgNVHQ4E
FgQU8EydfCmnaExACk0kN5voxj0qapkwDwYDVR0TAQH/BAUwAwEB/zAPBgNVHREE
CDAGhwR/AAABMA0GCSqGSIb3DQEBCwUAA4IBAQAu/RwCqiB0SjHnPJ5mT/pEJQvn
TXtWr527OiAHoX4webcyiPCpl3cNeDSLghAUKWymJSZhQCX4ciD3ygTk9tzpN4n+
4mVeEW2J9gEhhwztt0EI9Ujrb4UIIOBjakKA+dmXT9SK1rXc/yZ49rCKL1X5Ugq9
wqSjsu6EyHae80mPvMnTg7v4UtURiePPpigSeAcR2sSLUlgSv0qJpSSCCI/vO9b2
le3CdmbSXZMJR+FdklGgmLamMH/Ng5JCthSDSa1qpz0LQ1WeEBDIkrOEcQAK2pV9
mv7GyoYwuDokqrrkc4vBP7EmrIRmhev+HPPAsC/2MrCnwYK4Qi1PB07pc0xx
-----END CERTIFICATE-----`;
const ipKeyPem = `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQDo4ZD/+UqHc0lZ
eKYwrnaWS1lE/ODoIi7ShFlXf0YzY3zOyIiL1tMjR4oc3YwpZweCjiFbeVPLrAnW
E3CQNzqd4PdVbBChILd/tip4quPJ6+p9vafcSZA/IC/Ez64Qg4hNJvCavaRKfGnE
DgsGYdSYMPpi1ON8u4MX17X10kbeYh+kljonkpzV0QbT83RxnYFM9CWgDSZwJhza
IXa1h5lca8oFXpZSWY9Br+JmBHGPUJUZDYFBowrRlkmzBih4wEPMtqI3PO/P+Khr
h2tjhbLeyur4nlDJAJwzHSyRqOmtPHFd4+NRrA6VlXb+UbwbwLO3m4NlkfzAw0zZ
XH2WN6yRAgMBAAECggEAE3pJQ8WMlJ1he0aeZMg0wi+JZv4dDAFO5/vakplCLHpj
1hI67HJCbMsXG8CycESOId7kHpfcWLa6CGIOGjvKTunh2e7MycM4IcoBTaAiZvEw
xsVJ8MBk3IjDQgtqODaeG/DXsyONJg83k+amSKl+S9/d004RvE0dIu1/ajDlDUSg
FpAjWzQXtotlrerWBtEZSAnOaKns0LtZpqELwvP2L0AvGoZOyxIXA9W2LKFy5JJN
x2YqZynMl+3TaowTuwdU84jDxiMff92cp0UsUXBwHeUU/ww0vdOQe4J4u2NmIZu6
3oSoJjuYVvXA4KydpRgdZZW7ODh8Cf+U/+l9m8gvOQKBgQD+i8/h/xNKZVOZraC0
pKZ5otTfxOQ5XKxDjZrQwSjX0Lt3f2cwev0TNoxLDmGnSwTmh+SSB7XdN5UinyHr
6EMEBQoCeY8hcunfqoBxggehO8+TFoulTNY+oPr8ahe/7PYYEwG+f7ZrsAVyphuo
aV3D7mH6bRTBjI7kQO9F77bJ2QKBgQDqNhOaC/+1U/Fr/aNJT/H5vBBdfs+tLCCz
9FudsaTDoC+kqMy8ms9FrZ27fJKcruAx12YdIFvFn3MBeb2ifvX3nJSEMLzy/0cM
qqQWuIz1efGC7RRm4zhhMtZEFId6HbBBkTHG/2z9ZmDiEsZjSxbc3JtJ+z2yRow5
HxjRMXxNeQKBgDNMyiCp36FmumqGa5T8efCZuH1AmR5WZwFWUJUx2KFmF+IFcy56
Gvb8T1nxFA07OUmcqZwkoaprwUqw940ryhXNTi8hgI8lMa06F5jIs/DytOrX6Fzw
F12X4/1rBE5R22cOrZNO+dzKJM7uWzSdx5/tMyHdSgmX4lRuIcrefOBBAoGAVWw5
xALCVgFy2V9eEdwttldIZMFev5uLpfbm/2IOZSdkmRrT6apRFOnY0MwDsU/7B1K3
tMHblv2r9YrQhpbl4VTjuj8Ie1xuLomCZaMUDmhWlNkhitEu/AyNp7ERJJH1ekSZ
sinxN48CoRIV95sokI+Jt/cBrqcad68G3y28V4kCgYEA0mM36wXDaz5BUVZp2Pz1
L0pnRHYfct4m0egetHdjB8QAJ7/e0Xndh5aPWcN6cbdJYAmO7MhwzFtb8p+R+26L
bdPkJRKp7YCxX9jaLepkW2WPBRWkNucRlVV+J6XG3Ceme3gUMT+pwbSp7Uqs9ifo
9q2i8Pxe2pOAgCjkrYtviMA=
-----END PRIVATE KEY-----`;
const ipEncryptedKeyPem = `-----BEGIN ENCRYPTED PRIVATE KEY-----
MIIFNTBfBgkqhkiG9w0BBQ0wUjAxBgkqhkiG9w0BBQwwJAQQFOnO/3x998f6rhgP
knyrqQICCAAwDAYIKoZIhvcNAgkFADAdBglghkgBZQMEASoEEIBeTE07pTzDfitB
XM7gK6oEggTQzgQ01CKn+2M8T71N0xxkwCLk9U8+7TqOgnOv6+JwoFLqkw/GqWB8
2JKaN8n5Z/80eh7RqDcUrzjguPhbZYJK4M59Q5zV0Fvr2hnuZF8timAXC1CvMveY
n+yhsoF1+QNBT99F2EChsLB92NbgMY1J+vf2A60FEgJ4bpbi3U1zGlLWY7yvVXfy
nTPbLo4hKoh+dj1x3gKgZ6/sgsqmadCUPKgOTxWgLEMGg1tc6jqfa7RBTxMiy0CG
JFyP3Jke5lHeCZ0tUv9C2Mr+QPLXWoaBezBekz+fFdbdbcg/XuX0ItPahejrp25a
zVDA0JTMh56dSOJTW4RvgHkk836MUsI5lyDHbynM2MZw8L5EzFqpI4nbfqSLAveG
nPvQWbKd7WM/RRfHkyFsLLJSQPFxL+v8WnaXRsiPG933M7pL4p9ExQa5PCn4YD8t
eymhMiS0cXz9qrtutHjEC7m/2f2lakVp0Jsgj1nOcEORkta/D0PMS4lgs/7LM8ot
9ibonAnb6oSeDW0CK0YbOX4Qtv+W2JZEvbiWEJQOVVQ/J/t4rL/zLyTXa/rKWfv7
YdTkiUxIT+tv23+o6/LvNxiyvYhhDGhrmzk5zY16Uh6ui8e/Wi21Y4RJV8TB0XrN
rvjMjzV7SqVAvPvhxtSDtQbV+aq29bEbD1ZQLYP3H+0JJrHKqQaV/+sG7Suq/yYn
aBWBm88dam1CaoMdAV9KTEMZThjITqyymoxcBlsJwN6yYWmB5zzDQC7wA8NbR0Ru
jRqh6Dkm+rFWNpJ3WZf15pB3xqqBG5tdlY/zkI2LM6qObF2KTkt4nqsJZi1o3JB2
/JQhipFXLpLAuWpLEJVZNQbUF0meBX1/vHycy0eYOjjOdooNRrXR8zewcfKhKIVZ
84MEBh4eiKzrOP+Xu8uqekwk2yymFMZWkzKki5JEyYLKHBTERqRNzCKpdVBQDRLJ
g7eAmbGmL8+00SKhdLbuPSYEnTOprVMsfR4+6KNUPUlrEFyo9y5EykMbTGEDZ84B
OoyPGPNtMFjFVCIZpVaYuaypNQ7vKWu56uLVDI0boKeih7kF6GWC61Um/klngCKf
K72RV3Vi7goFpEwjTJXgwoC/bc+bLuck7Fpe17h+5v5IgRYXPLrxAzYKqPz9bpEc
qYzwylzUVQmZOB/nAvxCFp//negO86PfETnb/+RyGmD44HxgogvOYqBU3UyzQsYS
09y/Cto1ViGQAGQywlNnlP3xKVczetBron00m7SZ+zTk0bZmbSM/KpigpXAU9Eby
24s3zlxehRR9rCY+WkHYD02R2X4J5mwk3mn9Kl5XURL9SsZaCkYNRNufKBTU+kic
bOZX8TXdp0uAJ/BbjDkJ8ho3lfECEzh8F8+lgWbkffDO9tNtgDA6dUinrxHVgIKT
3n/yuezVlsuAa5nCSlGLOIb228VbgoAixf9AewVn3isGyBEKpbSuHpxt0tszpkg5
7A1Puc66gle9zuCb7qMA7ICmXvoZXwx74f2xFLcK1hMzvOQIqwOo0xh0uLSE93/M
wkWVYtRpr1FS8TiEYBw/SI7Q4hHog0LOekwZU5mZXaUhHo7NjFSqiaKqlnO2ZNIJ
AROABZzHIxGCYW/fp9SHleDDdMd2ktSR4o43gCWZ1YJ8mPsHewIyFBI=
-----END ENCRYPTED PRIVATE KEY-----`;

// The --cert-file and secret-file flags read through the FileSystem service, so the fixtures live in a memfs volume, never on disk. The secret
// files end in a newline, as `echo secret > file` writes them; the CLI trims it. The empty secret file is just that newline. The cert/key files
// are written by `beforeAll` below.
const memFs = createFsFromVolume(
  Volume.fromJSON({
    '/cert-ip.pem': ipCertPem,
    '/key-ip.pem': ipKeyPem,
    '/key-ip-encrypted.pem': ipEncryptedKeyPem,
    '/client-secret.txt': 'file-secret\n',
    '/empty-secret.txt': '\n',
    '/passphrase.txt': 'file-passphrase\n',
  })
);
const certFile = '/cert.pem';
const keyFile = '/key.pem';
const certIpFile = '/cert-ip.pem';
const encryptedIpKeyFile = '/key-ip-encrypted.pem';

const isConfigError = Predicate.isTagged('ConfigError');

const memFileSystem = FileSystem.makeNoop({
  exists: path => Effect.sync(() => memFs.existsSync(path)),
  readFileString: path =>
    Effect.try({
      try: () => String(memFs.readFileSync(path, 'utf8')),
      catch: cause => PlatformError.badArgument({ module: 'FileSystem', method: 'readFileString', cause }),
    }),
  writeFile: (path, data) =>
    Effect.try({
      try: () => {
        memFs.writeFileSync(path, Buffer.from(data));
      },
      catch: cause => PlatformError.badArgument({ module: 'FileSystem', method: 'writeFile', cause }),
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

const runCli = (args: ReadonlyArray<string>, envRecord: Record<string, string> = {}, sinks: Partial<Stdio.Stdio> = {}) =>
  Command.runWith(cli, { version: '1.2.0' })(args).pipe(
    Effect.provide([
      NodeServices.layer,
      Stdio.layerTest(sinks),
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
        expect(result.failure).toMatchObject({ message: expect.stringContaining('FLOWIN_CERT') });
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

  const capturingTokenServer = (useTls: boolean) =>
    Effect.acquireRelease(
      Effect.callback<CapturedTokenServer>(resume => {
        const authorization: Array<string | undefined> = [];
        const onRequest = (request: IncomingMessage, response: ServerResponse) => {
          authorization.push(request.headers['authorization']);
          response.writeHead(401, { 'content-type': 'application/json' });
          response.end('{"error":"invalid_client"}');
        };
        const server = useTls ? createHttpsServer({ cert: ipCertPem, key: ipKeyPem }, onRequest) : createServer(onRequest);
        server.listen(0, '127.0.0.1', () => {
          const address = server.address();
          if (address === null || typeof address === 'string') {
            resume(Effect.die(new Error('token server has no port')));
            return;
          }
          resume(
            Effect.succeed({
              authorization,
              tokenUrl: `${useTls ? 'https' : 'http'}://127.0.0.1:${address.port}/oauth2/token`,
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
      const server = yield* capturingTokenServer(false);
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
      const server = yield* capturingTokenServer(false);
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

  it.live('an empty --client-secret-file counts as absent and falls through to --client-secret over the env', () =>
    Effect.gen(function* () {
      const server = yield* capturingTokenServer(false);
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
            '/empty-secret.txt',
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

  it.live('--cert-passphrase-file overrides --cert-passphrase and FLOWIN_CERT_PASSPHRASE, trimming the file newline', () =>
    Effect.gen(function* () {
      const server = yield* capturingTokenServer(true);
      const error = yield* Effect.flip(
        runCli(
          [
            'suppliers',
            'list',
            '--client-id',
            'flag-id',
            '--cert-passphrase',
            'argv-passphrase',
            '--cert-passphrase-file',
            '/passphrase.txt',
            '--token-url',
            server.tokenUrl,
            '--cert-file',
            certIpFile,
            '--cert-key-file',
            encryptedIpKeyFile,
            '--ca-file',
            certIpFile,
          ],
          { ...envConfig, FLOWIN_CERT_PASSPHRASE: 'env-passphrase' }
        )
      );
      // Only the file passphrase (`file-passphrase`, trimmed) can unlock the encrypted key, so reaching the server's 401 proves it won.
      expect(error).toMatchObject({ _tag: 'FlowinTokenRequestRejected' });
      expect(secretFrom(Option.fromUndefinedOr(server.authorization[0]), 'flag-id')).toBe('env-secret');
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

  it.effect('refuses to print a document download to stdout without --output', () =>
    Effect.gen(function* () {
      const result = yield* runCli(['peppol', 'inbound-documents', 'get', 'document-1'], envConfig).pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure).toMatchObject({ _tag: 'CliUsageError', message: expect.stringContaining('--output') });
    })
  );

  it.effect('reports the missing --output usage error before any credential provisioning', () =>
    Effect.gen(function* () {
      const result = yield* runCli(['peppol', 'inbound-documents', 'get', 'document-1']).pipe(Effect.result);
      assert(Result.isFailure(result));
      expect(result.failure).toMatchObject({ _tag: 'CliUsageError', message: expect.stringContaining('--output') });
    })
  );

  it.effect('refuses --output together with --metadata', () =>
    Effect.gen(function* () {
      const result = yield* runCli(['peppol', 'inbound-documents', 'get', 'document-1', '--metadata', '--output', '/x.pdf'], envConfig).pipe(
        Effect.result
      );
      assert(Result.isFailure(result));
      expect(result.failure).toMatchObject({ _tag: 'CliUsageError', message: expect.stringContaining('--metadata') });
    })
  );

  it.effect('refuses --format together with --metadata', () =>
    Effect.gen(function* () {
      const result = yield* runCli(['peppol', 'inbound-documents', 'get', 'document-1', '--metadata', '--format', 'si-ubl'], envConfig).pipe(
        Effect.result
      );
      assert(Result.isFailure(result));
      expect(result.failure).toMatchObject({ _tag: 'CliUsageError', message: expect.stringContaining('--format') });
    })
  );

  it.live('writes a binary document download byte-identical to --output', () =>
    Effect.gen(function* () {
      const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0xff, 0xfe, 0x00, 0x80]);
      const seen: { accept: string | undefined } = { accept: undefined };
      const server = createServer((request, response) => {
        if (request.url === '/oauth2/token') {
          response.writeHead(200, { 'content-type': 'application/json' });
          response.end('{"access_token":"token-1","expires_in":3600}');
          return;
        }
        seen.accept = request.headers['accept'];
        response.writeHead(200, { 'content-type': 'application/pdf' });
        response.end(Buffer.from(pdfBytes));
      });
      yield* Effect.callback<void>(resume => {
        server.listen(0, '127.0.0.1', () => {
          resume(Effect.void);
        });
      });
      const { port } = server.address() as AddressInfo;
      yield* runCli(
        ['peppol', 'inbound-documents', 'get', 'document-1', '--output', '/download.pdf', '--base-url', `http://127.0.0.1:${port}`],
        envConfig
      ).pipe(
        Effect.ensuring(
          Effect.callback<void>(resume => {
            server.close(() => {
              resume(Effect.void);
            });
          })
        )
      );

      expect(seen.accept).not.toBe('application/vnd.api+json');
      expect([...(memFs.readFileSync('/download.pdf') as Buffer)]).toEqual([...pdfBytes]);
    })
  );

  it.live('prints the JSON:API metadata as JSON with --metadata', () =>
    Effect.gen(function* () {
      const seen: { accept: string | undefined } = { accept: undefined };
      const server = createServer((request, response) => {
        if (request.url === '/oauth2/token') {
          response.writeHead(200, { 'content-type': 'application/json' });
          response.end('{"access_token":"token-1","expires_in":3600}');
          return;
        }
        seen.accept = request.headers['accept'];
        response.writeHead(200, { 'content-type': 'application/vnd.api+json' });
        response.end(
          '{"data":{"id":"document-1","type":"peppolInboundDocument","attributes":{"createdAt":"2020-07-31T00:00:00Z","transmissionId":"faa1edcd-de0c-4df9-987d-ea4d264375de","issuerReference":"0208:0123456789","issuerName":"Example Issuer","documentNumber":"INV-2020-001","format":"bis-billing","technicalStatus":"accepted","representations":[{"format":"bis-billing","contentType":"application/xml"}]},"relationships":{"supplier":{"data":{"id":"supplier-1","type":"supplier"}},"businessDocumentStatus":{"data":{"id":"status-1","type":"peppolInboundDocumentBusinessStatus"}}}}}'
        );
      });
      yield* Effect.callback<void>(resume => {
        server.listen(0, '127.0.0.1', () => {
          resume(Effect.void);
        });
      });
      const { port } = server.address() as AddressInfo;
      const lines: Array<string> = [];
      const stdout = () =>
        Sink.forEach((chunk: string | Uint8Array) =>
          Effect.sync(() => {
            lines.push(typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk));
          })
        );
      yield* runCli(['peppol', 'inbound-documents', 'get', 'document-1', '--metadata', '--base-url', `http://127.0.0.1:${port}`], envConfig, {
        stdout,
      }).pipe(
        Effect.ensuring(
          Effect.callback<void>(resume => {
            server.close(() => {
              resume(Effect.void);
            });
          })
        )
      );

      expect(seen.accept).toBe('application/vnd.api+json');
      const output = Arr.join(lines, '');
      expect(output).toContain('"type": "peppolInboundDocument"');
      expect(output).toContain('"businessDocumentStatus"');
      expect(output).toContain('"representations"');
      expect(output).toContain('"contentType": "application/xml"');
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

      const withEnvTimeout = yield* Flowin.resolveCredentialsConfig({}).pipe(
        Effect.provide(
          Layer.succeed(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord({ ...envConfig, FLOWIN_REQUEST_TIMEOUT_MS: '2500' }))
        )
      );
      expect(withEnvTimeout.requestTimeoutMillis).toBe(2500);

      const withOverrideTimeout = yield* Flowin.resolveCredentialsConfig({ requestTimeoutMillis: 100 }).pipe(
        Effect.provide(
          Layer.succeed(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord({ ...envConfig, FLOWIN_REQUEST_TIMEOUT_MS: '2500' }))
        )
      );
      expect(withOverrideTimeout.requestTimeoutMillis).toBe(100);

      const badEnvTimeout = yield* Effect.flip(
        Flowin.resolveCredentialsConfig({}).pipe(
          Effect.provide(
            Layer.succeed(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord({ ...envConfig, FLOWIN_REQUEST_TIMEOUT_MS: 'abc' }))
          )
        )
      );
      expect(badEnvTimeout).toMatchObject({ _tag: 'ConfigError', message: expect.stringContaining('FLOWIN_REQUEST_TIMEOUT_MS') });
    })
  );

  it.effect('--request-timeout-ms reaches resolution and is validated there', () =>
    Effect.gen(function* () {
      const result = yield* runCli(['suppliers', 'list', '--request-timeout-ms', '-1'], envConfig).pipe(Effect.result);
      assert(Result.isFailure(result));
      assert(isConfigError(result.failure));
      expect(result.failure).toMatchObject({ message: expect.stringContaining('requestTimeoutMillis') });
    })
  );
});
