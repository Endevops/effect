import * as NodeServices from '@effect/platform-node/NodeServices';
import { assert, describe, expect, it, layer } from '@effect/vitest';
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
import * as TestConsole from 'effect/testing/TestConsole';
import { createFsFromVolume, Volume } from 'memfs';

import { cli } from './cli.ts';
import * as Flowin from './index.ts';

// Self-signed test certificate and key (ca reuses the cert). Only used to reach a closed local port.
const certPem = `-----BEGIN CERTIFICATE-----
MIIC7DCCAdSgAwIBAgIUMv4dXKJZ33V0za9sNVgzv0Q545kwDQYJKoZIhvcNAQEL
BQAwFjEUMBIGA1UEAwwLZmxvd2luLnRlc3QwHhcNMjYxMjE0MTY0OTA4WhcNMzYx
MjExMTY0OTA4WjAWMRQwEgYDVQQDDAtmbG93aW4udGVzdDCCASIwDQYJKoZIhvcN
AQEBBQADggEPADCCAQoCggEBALIA24yHWpMCXam9sd4RC799d6VdGsnQu/QJgL+F
7a5zGKF5TOPXyvx9KFoO+kphqKaw22IxdjwLHt1sddKJ4hgfeLej4l+gB3ogVOkA
5bX8pl82v5InvSno121fYyOcl6Mz9Fb9pZTQGnXDH740iNHe9WBjJIs2htFMA8L7
B5vVv2S3lUKuQ8N5YjVcHo2BIWWj1ArtBZXH3frhscv6XaECGOavHL7jb4yK8DH6
lpctMflp6YHhX3xAlYhi42cVPLm5F/fcNk1GufPU7QakkqUNVsDW2kpCvK8jzm7I
wn/sWZoNVfgst7F8FtlqGOuXJb25dBgAH3HMTNWruhM8A5MCAwEAAaMyMDAwHQYD
VR0OBBYEFEIu3jImo3uOlQrhqRnjuc52GtcdMA8GA1UdEwEB/wQFMAMBAf8wDQYJ
KoZIhvcNAQELBQADggEBAI9z7qrJ7WqL2dNRmkKZOj4a9Z43bwhK3dA00b97oDLX
bTvxV0hV3H09b7Nm5nsBQO+zp/BNcL+5VyFxtXIx9HvAuUTj8Kfi9gFyeOd/qSY/
IcPK/zg5fZUv0g8HLeb9SoPF3uNv5XaRR6z0Uo76zF1haxjhVWlBxRKJkvT4wck/
j5+B0pPCcf9uY/RiSlGWC1Ws0XDi8gesQ+AGWC1XM87xsLFyPoUYtuhGxwlMqWEo
okD0bG/XitGdhk2E0RtZxbdsf8VPxmn+mtdMMdR024il3fy5/mo8V4t+5nBm8reW
WBwWn0t+MMTqq5nvBi/EXg6CD5S8VBPutBVKb4zHJy8=
-----END CERTIFICATE-----`;
const keyPem = `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCyANuMh1qTAl2p
vbHeEQu/fXelXRrJ0Lv0CYC/he2ucxiheUzj18r8fShaDvpKYaimsNtiMXY8Cx7d
bHXSieIYH3i3o+JfoAd6IFTpAOW1/KZfNr+SJ70p6NdtX2MjnJejM/RW/aWU0Bp1
wx++NIjR3vVgYySLNobRTAPC+web1b9kt5VCrkPDeWI1XB6NgSFlo9QK7QWVx936
4bHL+l2hAhjmrxy+42+MivAx+paXLTH5aemB4V98QJWIYuNnFTy5uRf33DZNRrnz
1O0GpJKlDVbA1tpKQryvI85uyMJ/7FmaDVX4LLexfBbZahjrlyW9uXQYAB9xzEzV
q7oTPAOTAgMBAAECggEAO6xq7cUQmbkQ0k88OkCHqjXzLtY0HVUjNXAcH9jTsgh2
yOdD3hwhOhzxMqPTx6zOn7cpjNUdGIr32W47X44G5GRkkVfZE4qwBwKgxI4e9DAT
TFcryOEWmt6qncl9EFq2QSmxL5qP8IAFZtY3pYmyFn2C0EHcZektMCwmFK8YQWbK
KJqMCjBZ/O/wvmBCQt8YIMmAGkpjplZWQWKhbg3cTiGqBGwcZ2BULNJXU//qsY08
hpATmszCeaYEAKmUZE1Zs9BZJiPdWJoFl5VAPzYTIOWFF+WHMdYz0QkePIeVaXFi
7ShmOUJ+4HG4Ut8oZqPxI4xVmgiXXyL+Ljx8AjFTtQKBgQDx3n0IDABIuvNn+kdq
B6G6TenFfFEwk1KW8IyMzKd9tuIkn9BYRUmeP3tbk5JDCN31AWeRPoFDHk0aGLkO
LYnJB+40WEaik83Ocv4YlVOj5pSYlTy4iPUvQZGCvJdJutDeynBzD3AR3Uc8IddS
1VNNHbVykU7Ikz8R6U9CsV4JPQKBgQC8ZymAyjHudRptcSPnUXmxSEL7DFnq3zYE
jTELAWT3TNi9yQnzp2/jJm2ynmGhTF8qX+KsN5pJNfMu69xp3t27ffy5orT0vUW9
/UjD1UrSr7ZyMcsvh4EjzMrSd5GAlo9cOtYiS0lv6PmZ03rlSxjS5HQzgkY9vrhT
wb9565ztDwKBgQDWypaOhtnZvOxb8k9pQc3F/VsVHgmb8bjugkDO6Q/0/GxnyeTj
/uQZvJZ4BN1m2oECC3VF7xQr3sTp3/q3NImgFYLcyWgxCMFEDarJehMFAsgDmMSL
vFTA2qG2UHSp7VWABJdIFvWXZ8LTC9qEnR2U5kU0sQYd6WWhKmhQ+eJgoQKBgArV
A5XcCjLjmLliH+ZU0OJYfUFh3Gmcm8Z3N7KiSePOD0gaHvBbWBt/Qh9a69ISSgZt
rOKp77z11R2Fgg60OZtmCvnBWRYZK8FYpq5bvQmQALVgF4aMC+i7BY5EQaFbBrMO
zvD50ycUBgXKGu7D+pFlgSjU/KTgKkjmgtPHsCYRAoGAZ4DGam/gA/oVh+IK34oo
mog3kXATbIKC0F22Hk2ARQwCIcD3V9ecHxNkhHZ57wQ7FRCgYrAQeFgNzIqHVdfF
knJLyJdI1AiW/W/Yw85/YheHyGT/ZVFtZYRYCaVDtA2r8SbsIIYQTVUIZ+M0WF84
LkVzB2vdllOxipr+qh+RTQQ=
-----END PRIVATE KEY-----`;

// The --cert-file flags read through the FileSystem service, so the fixtures live in a memfs volume, never on disk.
const memFs = createFsFromVolume(Volume.fromJSON({ '/cert.pem': certPem, '/key.pem': keyPem }));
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

const envConfig = {
  FLOWIN_BASE_URL: 'http://127.0.0.1:9',
  FLOWIN_CERT: certPem,
  FLOWIN_CERT_CA: certPem,
  FLOWIN_CERT_KEY: keyPem,
  FLOWIN_CLIENT_ID: 'env-id',
  FLOWIN_CLIENT_SECRET: 'env-secret',
};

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
