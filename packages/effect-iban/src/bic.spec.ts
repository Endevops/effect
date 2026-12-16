import { describe, expect, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';

import { BICFromString, BICString } from './index.ts';

const format = SchemaIssue.makeFormatterDefault();

const isSchemaError = Predicate.isTagged('SchemaError');
const isBICString = Schema.is(BICString);
const decodeBIC = Schema.decodeEffect(BICFromString);
const decodeBICString = Schema.decodeEffect(BICString);

describe('BIC', () => {
  describe('BICString', () => {
    const cases: ReadonlyArray<readonly [string | null | undefined, boolean]> = [
      ['ABNANL2A', true],
      ['ABNANL2A000', true],
      ['ABNANL2AXXX', true],
      ['ABNAAA2AXXX', false],
      ['NOLADE21KIE', true],
      ['INGDDEFFXXX', true],
      ['INGDEFFXXX', false],
      ['ABN4NL2A', false],
      ['ABNANL2A01F', true],
      [null, false],
      [undefined, false],
      ['ABNAXX2A', false],
      ['', false],
    ];

    it.effect('checks the format and the country', () =>
      Effect.sync(() => {
        for (const [bic, expected] of cases) {
          expect(isBICString(bic)).toBe(expected);
        }
      })
    );

    it.effect('decodes lowercase input to the uppercase string it validated', () =>
      Effect.gen(function* () {
        expect(yield* decodeBICString('dnbanokk')).toBe('DNBANOKK');
        expect(yield* decodeBICString('ABNANL2A')).toBe('ABNANL2A');
      })
    );
  });

  describe('BICFromString', () => {
    it.effect('decodes the parts', () =>
      Effect.gen(function* () {
        const bic = yield* decodeBIC('ABNANL2A');
        expect(bic.value).toBe('ABNANL2A');
        expect(bic.bankCode).toBe('ABNA');
        expect(bic.countryCode).toBe('NL');
        expect(bic.locationCode).toBe('2A');
        expect(bic.branchCode).toEqual(Option.none());
        expect(bic.testBIC).toBe(false);
      })
    );

    it.effect('uppercases lowercase input', () =>
      Effect.gen(function* () {
        expect((yield* decodeBIC('dnbanokk')).value).toBe('DNBANOKK');
      })
    );

    it.effect('detects test BICs and branch codes', () =>
      Effect.gen(function* () {
        const bic = yield* decodeBIC('NEDSZAJ0XXX');
        expect(bic.bankCode).toBe('NEDS');
        expect(bic.countryCode).toBe('ZA');
        expect(bic.locationCode).toBe('J0');
        expect(bic.testBIC).toBe(true);
        expect(bic.branchCode).toEqual(Option.some('XXX'));
      })
    );

    it.effect('fails on an invalid BIC', () =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(decodeBIC('ABN7NL2A'));
        expect(isSchemaError(error)).toBe(true);
        expect(format(error.issue)).toContain('Wrong BIC format');
      })
    );

    it.effect('reports every failing check at once', () =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(decodeBICString('ABNAXX2'));
        const message = format(error.issue);
        expect(message).toContain('Unknown BIC country');
        expect(message).toContain('Wrong BIC format');
      })
    );
  });
});
