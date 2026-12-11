/**
 * @description `@endevops/effect-iban` -- IBAN, BBAN and BIC validation for Effect.
 *
 * The API is Effect-native: operations return `Effect`, nullable values are `Option`, and the data types are `Schema` classes.
 *
 * @example
 *   ```ts
 *   import * as Iban from '@endevops/effect-iban';
 *   import { Effect, Option } from 'effect';
 *
 *   const program = Effect.gen(function* () {
 *     const valid = yield* Iban.isValidIBAN(Option.some('NL91ABNA0417164300'));
 *     const parts = yield* Iban.extractIBAN(Option.some('NL91 ABNA 0417 1643 00'));
 *     return { valid, bank: parts.bankIdentifier };
 *   });
 *   ```;
 */
export * as Checksums from './checksums.ts';
export * from './bic.ts';
export * from './country.ts';
export * from './errors.ts';
export * from './iban.ts';
export * from './parsing.ts';
export * from './registry.ts';
