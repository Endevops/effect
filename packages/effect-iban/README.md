# @endevops/effect-iban

Effect-native IBAN, BBAN and BIC validation, extraction, composition and formatting.

## Install

```sh
pnpm add @endevops/effect-iban effect
```

`effect` is a peer dependency (`^4.1.0`).

## Use

```ts
import * as Iban from '@endevops/effect-iban';
import { Effect, Option } from 'effect';

const program = Effect.gen(function* () {
  const valid = yield* Iban.isValidIBAN(Option.some('NL91ABNA0417164300'));

  const issue = yield* Iban.validateIBAN(Option.some('NL91ABNA0517164300'));
  // issue // Option.some(a Schema issue: "Wrong IBAN checksum")

  const parts = yield* Iban.extractIBAN(Option.some('NL91 ABNA 0417 1643 00'));
  // parts.bankIdentifier // Option.some('ABNA')

  const composed = yield* Iban.composeIBAN({ countryCode: 'NL', bban: 'ABNA0417164300' });
  // composed // Option.some('NL91ABNA0417164300')

  const formatted = yield* Iban.friendlyFormatIBAN(Option.some('NL91ABNA0417164300'), '-');
  // formatted // Option.some('NL91-ABNA-0417-1643-00')

  return { valid, validation, parts, composed, formatted };
});

Effect.runPromise(program);
```

The API is Effect-native: every operation returns `Effect`, absent values are `Option` (functions that
accept optional text take an `Option` rather than `null`/`undefined`), the
data types (`IBAN`, `BIC`, `ExtractIBANResult`, ...) are `Schema` classes, and failures are
reported as the structured `SchemaIssue.Issue` tree. It deliberately is **not** a drop-in
replacement for plain-value helpers.

## Country registry

The bundled registry is immutable. Extend it explicitly and pass it to an operation:

```ts
import * as Iban from '@endevops/effect-iban';
import { Effect, Option } from 'effect';

const registry = Option.getOrThrow(Iban.withBBANValidation(Iban.defaultCountryRegistry, 'DE', () => false));

Effect.runPromise(Iban.isValidIBAN(Option.some('DE89370400440532013000'), { registry })); // false
Effect.runPromise(Iban.isValidIBAN(Option.some('DE89370400440532013000'))); // true
```

## CLI

The repository CLI is written with `effect/cli`:

```sh
pnpm cli registry build --input registry/registry.txt --output .generated-specs/registry.json
pnpm cli iban validate NL91ABNA0417164300
pnpm cli iban extract "NL91 ABNA 0417 1643 00"
pnpm cli iban compose --country NL --bban ABNA0417164300
pnpm cli iban format NL91ABNA0417164300 --separator -
pnpm cli bic extract ABNANL2A
```

## Development

See [AGENTS.md](./AGENTS.md). `pnpm check && pnpm typecheck && pnpm test`. Published tarballs ship `dist/` and the TypeScript sources under `src/` because the `development` export condition resolves to `./src/index.ts`; `*.spec.ts` suites and `*.oracle.property.test.ts` oracle suites are excluded from the published `files`. The `development` condition is declared in the source manifest for workspace and tooling resolution; `publishConfig` replaces `exports` in the published manifest, leaving it dist-only, and shipping `src/` is deliberate.

## License

MIT. See [LICENSE](./LICENSE).
