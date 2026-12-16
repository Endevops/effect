import { describe, expect, it } from '@effect/vitest';
import * as Arr from 'effect/Array';
import * as Digest from 'effect/crypto/Digest';
import * as Effect from 'effect/Effect';
import * as Num from 'effect/Number';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Record_ from 'effect/Record';
import * as SchemaIssue from 'effect/SchemaIssue';
import * as Str from 'effect/String';
import { readFileSync } from 'node:fs';

import { buildCountrySpecsSource } from './commands/registry.ts';
import {
  Checksums,
  composeIBAN,
  electronicFormatIBAN,
  extractIBAN,
  friendlyFormatIBAN,
  getCountrySpecifications,
  isValidBBAN,
  isValidIBAN,
  isQRIBAN,
  isSEPACountry,
  parseIBAN,
  sliceIdentifierRange,
  validateIBAN,
  withBBANValidation,
  withCountry,
  withoutBBANValidation,
  defaultCountryRegistry,
} from './index.ts';

const isInvalidIBAN = Predicate.isTagged('InvalidIBAN');

const validCases: ReadonlyArray<readonly [string, boolean]> = [
  ['NL91ABNA0417164300', true],
  ['NL50PSTB0000054322', true],
  ['NL91ABNA0517164300', false],
  ['AT611904300234573201', true],
  ['BY13NBRB3600900000002Z00AB00', true],
  ['CR25010200009074883572', true],
  ['DE89370400440532013000', true],
  ['ES9121000418450200051332', true],
  ['ES4901825500610201630983', true],
  ['ES8350210036679521296135', false],
  ['GT82TRAJ01020000001210029690', true],
  ['HR1210010051863000160', true],
  ['IQ98NBIQ850123456789012', true],
  ['IQ98 NBIQ 8501 2345 6789 012', true],
  ['JO94CBJO0010000000000131000302', true],
  ['PS92PALS000000000400123456702', true],
  ['RS35260005601001611379', true],
  ['SV62CENR00000000000000700025', true],
  ['TL380080012345678910157', true],
  ['GL8964710001000206', true],
  ['UA213996220000026007233566001', true],
  ['VA59001123000012345678', true],
  ['RS36260005601001611379', false],
  ['TL380080012345688910157', false],
  ['GL89647100010002067', false],
  ['GB29NWBK60161331926819', true],
  ['GB2LABBY09012857201707', false],
  ['GB00HLFX11016111455365', false],
  ['EG380019000500000000263180002', true],
  ['DZ580002100001113000000570', true],
  ['AO44123412341234123412341', true],
  ['BJ83A12312341234123412341234', true],
  ['BF42BF0840101300463574000390', true],
  ['BI4210000100010000332045181', true],
  ['CM1512341234123412341234123', true],
  ['CV05123412341234123412341', true],
  ['CV64000300008885500810176', true],
  ['IR081234123412341234123412', true],
  ['CI77A12312341234123412341234', true],
  ['MG4012341234123412341234123', true],
  ['ML75A12312341234123412341234', true],
  ['MZ97123412341234123412341', true],
  ['KM4600005000010010904400137', true],
  ['TD8960002000010271091600153', true],
  ['CG3930011000101013451300019', true],
  ['GA2140021010032001890020126', true],
  ['HN54PISA00000000000000123124', true],
  ['MA64011519000001205000534921', true],
  ['NI79BAMC00000000000003123123', true],
  ['NE58NE0380100100130305000268', true],
  ['TG53TG0090604310346500400070', true],
  ['CF4220001000010120069700160', true],
  ['DJ2110002010010409943020008', true],
  ['GQ7050002001003715228190196', true],
  ['GW04GW1430010181800637601', true],
  ['SC52BAHL01031234567890123456USD', true],
  ['LY83002048000020100120361', true],
  ['SN08SN0100152000048500003035', true],
  ['SD8811123456789012', true],
  ['SO061000001123123456789', true],
  ['PL10105000997603123456789123', true],
  ['BE68539007547034', true],
  ['BA391290079401028494', true],
  ['BA391990440001200279', true],
  ['MK07250120000058984', true],
  ['MK07500120050057453', true],
  ['ME25505000012345678951', true],
  ['ME25907000000005800138', true],
  ['PT50002600000524218600185', true],
  ['PT50000405010020500101441', true],
  ['SI56191000000123438', true],
  ['SI56051008000032875', true],
  ['CZ6508000000192000145399', true],
  ['CZ6508000000182000145399', false],
  ['EE443300338400100007', true],
  ['EE382200221020145685', true],
  ['EE901700017000000006', true],
  ['EE975500000550008329', true],
  ['FI2112345600000785', true],
  ['FI5542345670000081', true],
  ['FI6879826661004681', true],
  ['FI0488000710574083', true],
  ['FR1420041010050500013M02606', true],
  ['FR22200410100505QZABCMGEF65', true],
  ['MC5811222000010123456789030', true],
  ['MC1112739000700011111000H79', true],
  ['HU42117730161111101800000000', true],
  ['HU51100320000122013950000249', true],
  ['HU43100320000122032850002447', true],
  ['HU90100320000160120200000000', true],
  ['MN121234123456789123', true],
  ['SK3112000000198742637541', true],
  ['RU0204452560040702810412345678901', true],
  ['NL08INGB0000000555', true],
  ['NL08INGB0012345555', false],
  ['..', false],
  ['SI94BARC102', false],
  ['CH4431999123000889012', true],
  ['FK88SC123456789012', true],
  ['OM810180000001299123456', true],
  ['YE15CBYE0001018861234567891234', true],
];

describe('IBAN', () => {
  describe('isValidIBAN', () => {
    it.effect('matches the expected result for every registry sample', () =>
      Effect.gen(function* () {
        for (const [iban, expected] of validCases) {
          expect(yield* isValidIBAN(Option.some(iban))).toBe(expected);
        }
      })
    );

    it.effect('treats null and undefined as invalid', () =>
      Effect.gen(function* () {
        expect(yield* isValidIBAN(Option.none())).toBe(false);
        expect(yield* isValidIBAN(Option.none())).toBe(false);
      })
    );

    it.effect('allows QR-IBANs by default and rejects them when asked', () =>
      Effect.gen(function* () {
        expect(yield* isValidIBAN(Option.some('CH4431999123000889012'))).toBe(true);
        expect(yield* isValidIBAN(Option.some('CH4431999123000889012'), { allowQRIBAN: false })).toBe(false);
      })
    );
  });

  describe('checksum precision', () => {
    // Arbitrary-precision reference: JavaScript numbers lose integers above 2^53, BigInt never does.
    const numeric = (value: string): string =>
      Arr.join('')(
        Arr.map(Str.split('')(value), character =>
          Str.charCodeAt(0)(character).pipe(
            Option.filter(Num.between({ minimum: 65, maximum: 90 })),
            Option.map(code => (code - 55).toString()),
            Option.getOrElse(() => character)
          )
        )
      );

    it.effect('matches BigInt for every country length in the registry', () =>
      Effect.sync(() => {
        for (const [countryCode, spec] of Record_.toEntries(defaultCountryRegistry.countries)) {
          if (spec.chars === undefined) continue;
          const bban = Str.repeat(spec.chars - 4)('0');
          const iban = `${countryCode}00${bban}`;
          expect(Option.getOrThrow(Checksums.mod9710Iban(iban))).toBe(Number(BigInt(numeric(Str.slice(4)(iban) + Str.slice(0, 4)(iban))) % 97n));
          const checkDigits = Str.padStart(2, '0')(`${98 - Number(BigInt(numeric(Str.slice(4)(iban) + Str.slice(0, 4)(iban))) % 97n)}`);
          expect(Checksums.isValidIBANChecksum(countryCode + checkDigits + bban)).toBe(true);
        }
      })
    );

    it.effect('matches BigInt for every valid registry sample', () =>
      Effect.sync(() => {
        for (const [rawIban, expected] of validCases) {
          if (!expected) continue;
          const iban = Str.toUpperCase(Str.replaceAll(/[\s.-]+/g, '')(rawIban));
          expect(Option.getOrThrow(Checksums.mod9710Iban(iban))).toBe(Number(BigInt(numeric(Str.slice(4)(iban) + Str.slice(0, 4)(iban))) % 97n));
        }
      })
    );

    it.effect('matches BigInt on a numeric string far beyond the safe integer range', () =>
      Effect.sync(() => {
        const value = Str.repeat(30)('1234567890');
        expect(Option.getOrThrow(Checksums.mod9710(value))).toBe(Number(BigInt(numeric(value)) % 97n));
      })
    );
  });

  describe('validateIBAN', () => {
    const format = SchemaIssue.makeFormatterDefault();
    const cases: ReadonlyArray<readonly [string | null | undefined, ReadonlyArray<string>, ReadonlyArray<string>?]> = [
      ['..', ['No IBAN provided']],
      ['NL91 ABNA 0417 1643 00', []],
      ['NL91ABNA0517164300', ['Wrong IBAN checksum']],
      ['XX91ABNA0517164300', ['Unknown IBAN country']],
      ['NL', ['Wrong IBAN length', 'Wrong BBAN format', 'Check digits must be two numbers', 'Wrong IBAN checksum']],
      ['NL9ZA8NA057164300', ['Wrong IBAN length', 'Wrong BBAN format', 'Check digits must be two numbers', 'Wrong IBAN checksum']],
      ['CH4431999123000889012', []],
      ['CH4431999123000889012', ['QR-IBAN is not allowed'], ['--no-qriban']],
      ['LY83002048000020100120361', []],
      ['RU0204452560040702810412345678901', []],
      ['SD8811123456789012', []],
      ['SO061000001123123456789', []],
    ];

    it.effect('reports every failing check as a Schema issue', () =>
      Effect.gen(function* () {
        for (const [iban, expected, flags] of cases) {
          const issue = yield* validateIBAN(Option.fromNullishOr(iban), { allowQRIBAN: !(flags ?? []).includes('--no-qriban') });
          if (expected.length === 0) {
            expect(issue).toEqual(Option.none());
          } else {
            const message = issue.pipe(Option.getOrThrow, format);
            for (const part of expected) expect(message).toContain(part);
          }
        }
      })
    );

    it.effect('reports missing input', () =>
      Effect.gen(function* () {
        for (const iban of [null, '', undefined]) {
          expect(Option.isSome(yield* validateIBAN(Option.fromNullishOr(iban)))).toBe(true);
        }
        expect(format(Option.getOrThrow(yield* validateIBAN(Option.some(''))))).toContain('No IBAN provided');
      })
    );
  });

  describe('isValidBBAN', () => {
    it.effect('validates the account part against the country', () =>
      Effect.gen(function* () {
        expect(yield* isValidBBAN(Option.some('ABNA0417164300'), Option.some('NL'))).toBe(true);
        expect(yield* isValidBBAN(Option.some('PSTB0000054322'), Option.some('NL'))).toBe(true);
        expect(yield* isValidBBAN(Option.some('A7NA0417164300'), Option.some('NL'))).toBe(false);
        expect(yield* isValidBBAN(Option.some('ABNA0417164300'), Option.some('ZZ'))).toBe(false);
        expect(yield* isValidBBAN(Option.some('ABNA0417164300'), Option.none())).toBe(false);
        expect(yield* isValidBBAN(Option.some('12043175441'), Option.some('NO'))).toBe(false);
        expect(yield* isValidBBAN(Option.some('12043175449'), Option.some('NO'))).toBe(true);
        expect(yield* isValidBBAN(Option.some('1204317544'), Option.some('NO'))).toBe(false);
      })
    );
  });

  describe('composeIBAN', () => {
    it.effect('computes the check digits or returns none', () =>
      Effect.gen(function* () {
        expect(yield* composeIBAN({ countryCode: 'NL', bban: 'ABNA0417164300' })).toEqual(Option.some('NL91ABNA0417164300'));
        expect(yield* composeIBAN({ countryCode: 'ZZ', bban: 'ABNA0417164300' })).toEqual(Option.none());
        expect(yield* composeIBAN({ countryCode: 'NL', bban: 'A7NA0417164300' })).toEqual(Option.none());
        expect(yield* composeIBAN({ countryCode: 'NL', bban: 'ABNA04171Z4300' })).toEqual(Option.none());
        expect(yield* composeIBAN({ countryCode: 'NL', bban: 'ABNA04171643000' })).toEqual(Option.none());
        expect(yield* composeIBAN({ bban: 'ABNA04171643000' })).toEqual(Option.none());
        expect(yield* composeIBAN({ countryCode: 'NL', bban: null })).toEqual(Option.none());
      })
    );
  });

  describe('extractIBAN', () => {
    it.effect('extracts identifiers for valid IBANs', () =>
      Effect.gen(function* () {
        const brazil = yield* extractIBAN(Option.some('BR9700360305000010009795493P1'));
        expect(brazil.valid).toBe(true);
        expect(Option.getOrNull(brazil.iban)).toBe('BR9700360305000010009795493P1');
        expect(Option.getOrNull(brazil.bban)).toBe('00360305000010009795493P1');
        expect(Option.getOrNull(brazil.countryCode)).toBe('BR');
        expect(Option.getOrNull(brazil.accountNumber)).toBe('0009795493P1');
        expect(Option.getOrNull(brazil.bankIdentifier)).toBe('00360305');
        expect(Option.getOrNull(brazil.branchIdentifier)).toBe('00001');

        const france = yield* extractIBAN(Option.some('FR3330002005500000157841Z25'));
        expect(Option.getOrNull(france.accountNumber)).toBe('005500000157841Z25');
        expect(Option.getOrNull(france.bankIdentifier)).toBe('30002');
        expect(france.branchIdentifier).toEqual(Option.none());

        const slovenia = yield* extractIBAN(Option.some('SI56263300012039086'));
        expect(Option.getOrNull(slovenia.accountNumber)).toBe('0012039086');
        expect(Option.getOrNull(slovenia.bankIdentifier)).toBe('26330');
        expect(slovenia.branchIdentifier).toEqual(Option.none());

        const germany = yield* extractIBAN(Option.some('DE75512108001245126199'));
        expect(Option.getOrNull(germany.accountNumber)).toBe('1245126199');
        expect(Option.getOrNull(germany.bankIdentifier)).toBe('51210800');

        const spain = yield* extractIBAN(Option.some('ES6000491500051234567892'));
        expect(Option.getOrNull(spain.accountNumber)).toBe('051234567892');
        expect(Option.getOrNull(spain.bankIdentifier)).toBe('0049');
        expect(Option.getOrNull(spain.branchIdentifier)).toBe('1500');

        const yemen = yield* extractIBAN(Option.some('YE15CBYE0001018861234567891234'));
        expect(Option.getOrNull(yemen.bankIdentifier)).toBe('CBYE');
        expect(Option.getOrNull(yemen.branchIdentifier)).toBe('0001');

        const iceland = yield* extractIBAN(Option.some('IS140159260076545510730339'));
        expect(Option.getOrNull(iceland.accountNumber)).toBe('260076545510730339');
        expect(Option.getOrNull(iceland.bankIdentifier)).toBe('01');
        expect(Option.getOrNull(iceland.branchIdentifier)).toBe('59');

        const andorra = yield* extractIBAN(Option.some('AD1200012030200359100100'));
        expect(Option.getOrNull(andorra.accountNumber)).toBe('200359100100');
        expect(Option.getOrNull(andorra.bankIdentifier)).toBe('0001');
        expect(Option.getOrNull(andorra.branchIdentifier)).toBe('2030');
      })
    );

    it.effect('normalizes spaces and dashes', () =>
      Effect.gen(function* () {
        for (const input of ['NL91 ABNA 0417 1643 00', 'NL91-ABNA-0417-1643-00']) {
          const result = yield* extractIBAN(Option.some(input));
          expect(result.valid).toBe(true);
          expect(Option.getOrNull(result.iban)).toBe('NL91ABNA0417164300');
          expect(Option.getOrNull(result.bban)).toBe('ABNA0417164300');
          expect(Option.getOrNull(result.countryCode)).toBe('NL');
          expect(Option.getOrNull(result.accountNumber)).toBe('0417164300');
        }
      })
    );

    it.effect('reports invalid IBANs without identifiers', () =>
      Effect.gen(function* () {
        const result = yield* extractIBAN(Option.some('BR970036030510009795493P1'));
        expect(result.valid).toBe(false);
        expect(Option.getOrNull(result.iban)).toBe('BR970036030510009795493P1');
        expect(result.bban).toEqual(Option.none());
        expect(result.countryCode).toEqual(Option.none());
      })
    );
  });

  describe('formatting', () => {
    it.effect('electronicFormatIBAN removes separators and uppercases', () =>
      Effect.gen(function* () {
        expect(yield* electronicFormatIBAN(Option.some('BR97 0036 0305 0000 1000 9795 493P 1'))).toEqual(
          Option.some('BR9700360305000010009795493P1')
        );
        expect(yield* electronicFormatIBAN(Option.none())).toEqual(Option.none());
      })
    );

    it.effect('friendlyFormatIBAN groups in fours', () =>
      Effect.gen(function* () {
        expect(yield* friendlyFormatIBAN(Option.some('BR97 0036-030500001000-9795493-P1'))).toEqual(
          Option.some('BR97 0036 0305 0000 1000 9795 493P 1')
        );
        expect(yield* friendlyFormatIBAN(Option.some('BR97 0036-030500001000-9795493-P1'), '-')).toEqual(
          Option.some('BR97-0036-0305-0000-1000-9795-493P-1')
        );
        expect(yield* friendlyFormatIBAN(Option.none())).toEqual(Option.none());
        expect(yield* friendlyFormatIBAN(Option.none())).toEqual(Option.none());
        expect(yield* friendlyFormatIBAN(Option.some(''))).toEqual(Option.some(''));
      })
    );
  });

  describe('country predicates', () => {
    it.effect('isSEPACountry follows the registry', () =>
      Effect.gen(function* () {
        expect(yield* isSEPACountry(Option.some('NL'))).toBe(true);
        expect(yield* isSEPACountry(Option.some('PK'))).toBe(false);
        expect(yield* isSEPACountry(Option.some('XX'))).toBe(false);
      })
    );

    it.effect('isQRIBAN recognizes Swiss and Liechtenstein institution ids', () =>
      Effect.gen(function* () {
        expect(yield* isQRIBAN(Option.some('CH4431999123000889012'))).toBe(true);
        expect(yield* isQRIBAN(Option.some('NL50PSTB0000054322'))).toBe(false);
      })
    );
  });

  describe('parseIBAN', () => {
    it.effect('returns the validated parts', () =>
      Effect.gen(function* () {
        const parsed = yield* parseIBAN('NL91 ABNA 0417 1643 00');
        expect(parsed.value).toBe('NL91ABNA0417164300');
        expect(parsed.countryCode).toBe('NL');
        expect(parsed.checkDigits).toBe('91');
        expect(parsed.bban).toBe('ABNA0417164300');
      })
    );

    it.effect('fails with the Schema issue tree', () =>
      Effect.gen(function* () {
        const error = yield* parseIBAN('NL91ABNA0517164300').pipe(Effect.flip);
        expect(isInvalidIBAN(error)).toBe(true);
        expect(SchemaIssue.makeFormatterDefault()(error.issue)).toContain('Wrong IBAN checksum');
      })
    );
  });

  describe('normalization', () => {
    // Every IBAN/BBAN entry point strips spaces, dashes and dots and uppercases, so the
    // variants below must agree wherever the README decision table says they normalize.
    const variants: ReadonlyArray<string> = [
      'NL91ABNA0417164300',
      'nl91abna0417164300',
      'NL91 ABNA 0417 1643 00',
      'NL91-ABNA-0417-1643-00',
      'NL91.ABNA.0417.1643.00',
      'nl91-abna 0417.1643 00',
    ];

    it.effect('isValidIBAN, validateIBAN, parseIBAN and extractIBAN agree on every variant', () =>
      Effect.gen(function* () {
        for (const input of variants) {
          expect(yield* isValidIBAN(Option.some(input))).toBe(true);
          expect(yield* validateIBAN(Option.some(input))).toEqual(Option.none());
          expect((yield* parseIBAN(input)).value).toBe('NL91ABNA0417164300');
          const extracted = yield* extractIBAN(Option.some(input));
          expect(extracted.valid).toBe(true);
          expect(Option.getOrNull(extracted.iban)).toBe('NL91ABNA0417164300');
          expect(yield* electronicFormatIBAN(Option.some(input))).toEqual(Option.some('NL91ABNA0417164300'));
        }
      })
    );

    it.effect('dotted Belgian input agrees across IBAN and BBAN functions', () =>
      Effect.gen(function* () {
        expect(yield* isValidIBAN(Option.some('BE68.5390.0754.7034'))).toBe(true);
        expect((yield* parseIBAN('BE68.5390.0754.7034')).value).toBe('BE68539007547034');
        expect((yield* extractIBAN(Option.some('BE68.5390.0754.7034'))).valid).toBe(true);
        expect(yield* isValidBBAN(Option.some('539.007547.034'), Option.some('BE'))).toBe(true);
        expect(yield* isValidBBAN(Option.some('539 0075 47034'), Option.some('be'))).toBe(true);
        expect(yield* composeIBAN({ countryCode: 'be', bban: '539.007547.034' })).toEqual(Option.some('BE68539007547034'));
        expect(yield* composeIBAN({ countryCode: 'BE', bban: '539-0075-47034' })).toEqual(Option.some('BE68539007547034'));
      })
    );

    it.effect('composeIBAN normalizes the country code like the BBAN', () =>
      Effect.gen(function* () {
        expect(yield* composeIBAN({ countryCode: 'nl', bban: 'abna0417164300' })).toEqual(Option.some('NL91ABNA0417164300'));
        expect(yield* isSEPACountry(Option.some('nl'))).toBe(true);
        expect(yield* isQRIBAN(Option.some('ch44 3199 9123 0008 8901 2'))).toBe(true);
      })
    );

    it.effect('exported Checksums strip separators and case uniformly', () =>
      Effect.sync(() => {
        expect(Checksums.checkBelgianBBAN('539.007547.034')).toBe(true);
        expect(Checksums.checkSpainBBAN('2100 0418 4502 0005 1332')).toBe(true);
        expect(Checksums.checkSpainBBAN('2100.0418.4502.0005.1332')).toBe(true);
        expect(Checksums.checkPolandBBAN('1050 0099 7603 1234 5678 9123')).toBe(true);
        expect(Checksums.checkCroatianBBAN('1001 0051 8630 0016 0')).toBe(true);
        expect(Checksums.checkCzechAndSlovakBBAN('0800 0000 1920 0014 5399')).toBe(true);
        expect(Checksums.checkEstonianBBAN('3300 3384 0010 0007')).toBe(true);
        expect(Checksums.checkHungarianBBAN('1177 3016 1111 1018 0000 0000')).toBe(true);
        expect(Checksums.checkFrenchBBAN('20041010050500013m02606')).toBe(true);
        expect(Checksums.checkNorwayBBAN('12043175449')).toBe(true);
        expect(Checksums.checkNorwayBBAN('1204 3175 449')).toBe(true);
        expect(Checksums.isValidIBANChecksum('NL91 ABNA 0417 1643 00')).toBe(true);
        expect(Option.getOrThrow(Checksums.mod9710Iban('nl91-abna0417164300'))).toBe(Option.getOrThrow(Checksums.mod9710Iban('NL91ABNA0417164300')));
      })
    );
  });

  describe('country registry', () => {
    it.effect('exposes the public specifications', () =>
      Effect.gen(function* () {
        const specs = yield* getCountrySpecifications();
        expect(specs['BE']!.chars).toEqual(Option.some(16));
        expect(specs['AF']!.chars).toEqual(Option.none());
        expect(specs['AL']!.bbanRegexp).toEqual(Option.some('^[0-9]{8}[A-Z0-9]{16}$'));
        expect(specs['AF']!.bbanRegexp).toEqual(Option.none());
        expect(specs['BA']!.ibanRegistry).toBe(true);
        expect(specs['AO']!.ibanRegistry).toBe(false);
        expect(specs['NL']!.sepa).toBe(true);
        expect(specs['PK']!.sepa).toBe(false);
      })
    );

    it.effect('extends immutably', () =>
      Effect.gen(function* () {
        const registry = withCountry(defaultCountryRegistry, 'XX', { chars: 24, bbanRegexp: '^[0-9]{8}[A-Z0-9]{12}$', ibanRegistry: true });
        const specs = yield* getCountrySpecifications(registry);
        expect(specs['XX']!.chars).toEqual(Option.some(24));
        expect(specs['XX']!.bbanRegexp).toEqual(Option.some('^[0-9]{8}[A-Z0-9]{12}$'));
        expect(specs['XX']!.ibanRegistry).toBe(true);
        expect(specs['XX']!.sepa).toBe(false);
        expect((yield* getCountrySpecifications())['XX']).toBeUndefined();
      })
    );

    it.effect('attaches a custom BBAN validation explicitly', () =>
      Effect.gen(function* () {
        const registry = Option.getOrThrow(withBBANValidation(defaultCountryRegistry, 'DE', () => false));
        expect(yield* isValidIBAN(Option.some('DE89370400440532013000'), { registry })).toBe(false);
        expect(yield* isValidIBAN(Option.some('DE89370400440532013000'))).toBe(true);
        expect(withBBANValidation(defaultCountryRegistry, 'XY', () => true)).toEqual(Option.none());
      })
    );

    it.effect('deep-freezes the default registry so mutation cannot leak into it', () =>
      Effect.sync(() => {
        expect(Object.isFrozen(defaultCountryRegistry)).toBe(true);
        expect(Object.isFrozen(defaultCountryRegistry.countries)).toBe(true);
        expect(Object.isFrozen(defaultCountryRegistry.countries['NL'])).toBe(true);

        expect(Reflect.set(defaultCountryRegistry.countries['NL']!, 'chars', 999)).toBe(false);
        expect(defaultCountryRegistry.countries['NL']?.chars).toBe(18);

        const extended = withCountry(defaultCountryRegistry, 'XX', { chars: 16, bbanRegexp: '^[0-9]{12}$' });
        expect(Reflect.set(extended.countries['XX']!, 'chars', 999)).toBe(false);
        expect(Reflect.set(extended.countries['NL']!, 'chars', 999)).toBe(false);
        expect(extended.countries['XX']?.chars).toBe(16);
        expect(defaultCountryRegistry.countries['NL']?.chars).toBe(18);
        expect(defaultCountryRegistry.countries['XX']).toBeUndefined();

        const definition = { chars: 16, bbanRegexp: '^[0-9]{12}$' };
        const registry = withCountry(defaultCountryRegistry, 'YY', definition);
        definition.chars = 999;
        expect(registry.countries['YY']?.chars).toBe(16);
        expect(withoutBBANValidation(defaultCountryRegistry, 'DE').countries['DE']?.bbanValidation).toBeUndefined();
        expect(sliceIdentifierRange('ABNA0417164300', '4-7')).toEqual(Option.some('0417'));
      })
    );

    it.effect('fails validation, BBAN validation and composition coherently for partial definitions', () =>
      Effect.gen(function* () {
        const format = SchemaIssue.makeFormatterDefault();
        const ibanFor = (code: string, bban: string): string => {
          const remainder = Option.getOrThrow(Checksums.mod9710Iban(`${code}00${bban}`));
          return `${code}${Str.padStart(2, '0')(`${98 - remainder}`)}${bban}`;
        };

        for (const definition of [{ bbanRegexp: '^[0-9]{12}$' }, { chars: 16 }]) {
          const registry = withCountry(defaultCountryRegistry, 'XX', definition);
          const iban = ibanFor('XX', '123456789012');
          expect(yield* isValidIBAN(Option.some(iban), { registry })).toBe(false);
          expect(format(Option.getOrThrow(yield* validateIBAN(Option.some(iban), { registry })))).toContain('Unknown IBAN country "XX"');
          expect(yield* isValidBBAN(Option.some('123456789012'), Option.some('XX'), registry)).toBe(false);
          expect(yield* composeIBAN({ countryCode: 'XX', bban: '123456789012' }, registry)).toEqual(Option.none());
        }

        const complete = withCountry(defaultCountryRegistry, 'XX', { chars: 16, bbanRegexp: '^[0-9]{12}$' });
        const iban = ibanFor('XX', '123456789012');
        expect(yield* isValidIBAN(Option.some(iban), { registry: complete })).toBe(true);
        expect(yield* isValidBBAN(Option.some('123456789012'), Option.some('XX'), complete)).toBe(true);
        expect(yield* composeIBAN({ countryCode: 'XX', bban: '123456789012' }, complete)).toEqual(Option.some(iban));
      })
    );
  });

  describe('national check letters', () => {
    const withCheckDigits = (countryCode: string, bban: string): string => {
      const remainder = Option.getOrThrow(Checksums.mod9710Iban(`${countryCode}00${bban}`));
      return `${countryCode}${Str.padStart(2, '0')(`${98 - remainder}`)}${bban}`;
    };

    it.effect('rejects a wrong Italian CIN (valid IBAN checksum, wrong CIN letter)', () =>
      Effect.gen(function* () {
        expect(yield* isValidIBAN(Option.some('IT60X0542811101000000123456'))).toBe(true);
        expect(yield* isValidIBAN(Option.some(withCheckDigits('IT', 'A0542811101000000123456')))).toBe(false);
        expect(yield* composeIBAN({ countryCode: 'IT', bban: 'A0542811101000000123456' })).toEqual(Option.none());
        expect(Option.isSome(yield* composeIBAN({ countryCode: 'IT', bban: 'X0542811101000000123456' }))).toBe(true);
        // Odd-position letters use the CIN substitution table (A=1), not face value (A=0):
        // the account below puts A at an odd position of the 22-character remainder.
        expect(yield* isValidIBAN(Option.some('IT44U0542811101A00000000000'))).toBe(true);
        expect(yield* isValidIBAN(Option.some('IT04T0542811101A00000000000'))).toBe(false);
      })
    );

    it.effect('rejects a wrong San Marino CIN', () =>
      Effect.gen(function* () {
        expect(yield* isValidIBAN(Option.some('SM86U0322509800000000270100'))).toBe(true);
        expect(yield* isValidIBAN(Option.some(withCheckDigits('SM', 'A0322509800000000270100')))).toBe(false);
        expect(yield* composeIBAN({ countryCode: 'SM', bban: 'A0322509800000000270100' })).toEqual(Option.none());
        // Same odd-position letter case as Italy: correct CIN is I (odd table), H is face value.
        expect(yield* isValidIBAN(Option.some('SM15I0322509800A00000000000'))).toBe(true);
        expect(yield* isValidIBAN(Option.some('SM72H0322509800A00000000000'))).toBe(false);
      })
    );

    // Standard Italian CIN odd-position substitution tables (positions counted from 1).
    const CIN_ODD_DIGITS: Readonly<Record<string, number>> = { '0': 1, '1': 0, '2': 5, '3': 7, '4': 9, '5': 13, '6': 15, '7': 17, '8': 19, '9': 21 };
    const CIN_ODD_LETTERS: Readonly<Record<string, number>> = {
      A: 1,
      B: 0,
      C: 5,
      D: 7,
      E: 9,
      F: 13,
      G: 15,
      H: 17,
      I: 19,
      J: 21,
      K: 2,
      L: 4,
      M: 18,
      N: 20,
      O: 11,
      P: 3,
      Q: 6,
      R: 8,
      S: 12,
      T: 14,
      U: 16,
      V: 22,
      W: 25,
      X: 24,
      Y: 23,
      Z: 23,
    };
    const CIN_LETTERS = Str.split('')('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    const expectedCin = (rest: string): string => {
      let sum = 0;
      for (const [character, index] of Arr.map(Str.split('')(rest), (character, index) => [character, index] as const)) {
        const code = Option.getOrThrow(Str.charCodeAt(0)(character));
        const oddPosition = index % 2 === 0;
        if (Num.between({ minimum: 48, maximum: 57 })(code)) sum += oddPosition ? CIN_ODD_DIGITS[character]! : code - 48;
        else sum += oddPosition ? CIN_ODD_LETTERS[character]! : code - 65;
      }
      return CIN_LETTERS[sum % 26]!;
    };

    it.effect('applies the standard CIN odd-position letter table for every A-Z letter', () =>
      Effect.gen(function* () {
        for (const letter of CIN_LETTERS) {
          const rest = `0000000000${letter}00000000000`;
          const cin = expectedCin(rest);
          const wrongCin = CIN_LETTERS[(CIN_LETTERS.indexOf(cin) + 1) % 26]!;
          expect(yield* isValidIBAN(Option.some(withCheckDigits('IT', `${cin}${rest}`)))).toBe(true);
          expect(yield* isValidIBAN(Option.some(withCheckDigits('IT', `${wrongCin}${rest}`)))).toBe(false);
        }
      })
    );

    it.effect('validates the CIN odd-letter table range M through Y at an odd position', () =>
      Effect.gen(function* () {
        expect(yield* isValidIBAN(Option.some('IT75C0000000000M00000000000'))).toBe(true);
        expect(yield* isValidIBAN(Option.some('IT19U0000000000M00000000000'))).toBe(false);
        expect(yield* isValidIBAN(Option.some('SM06C0000000000M00000000000'))).toBe(true);
        expect(yield* isValidIBAN(Option.some('SM47U0000000000M00000000000'))).toBe(false);
        expect(yield* isValidIBAN(Option.some('IT72J0000000000W00000000000'))).toBe(true);
        expect(yield* isValidIBAN(Option.some('IT15K0000000000W00000000000'))).toBe(false);
        expect(yield* isValidIBAN(Option.some('IT13H0000000000Y00000000000'))).toBe(true);
        expect(yield* isValidIBAN(Option.some('IT53I0000000000Y00000000000'))).toBe(false);
        expect(Checksums.checkItalianCINBBAN('c000 0000000m 00000000000')).toBe(true);
      })
    );

    it.effect('rejects a flipped RIB key digit for France, Monaco and every French territory sharing the format', () =>
      Effect.gen(function* () {
        const badBban = '20041010050500013M02607';
        for (const code of ['FR', 'MC', 'BL', 'GF', 'GP', 'MF', 'MQ', 'NC', 'PF', 'PM', 'RE', 'TF', 'WF', 'YT']) {
          expect(yield* isValidIBAN(Option.some(withCheckDigits(code, badBban)))).toBe(false);
        }
        expect(Option.isSome(yield* composeIBAN({ countryCode: 'GF', bban: '20041010050500013M02606' }))).toBe(true);
        expect(yield* composeIBAN({ countryCode: 'GF', bban: badBban })).toEqual(Option.none());
      })
    );
  });

  describe('registry meta-validation', () => {
    const registryText = readFileSync(new URL('../registry/registry.txt', import.meta.url), 'latin1');
    const swiftRows = new Map<string, ReadonlyArray<string>>();
    for (const line of Str.split('\n')(registryText)) {
      const [label, ...cells] = Arr.map(Str.split('\t')(line), Str.trim);
      if (label !== '' && !swiftRows.has(label)) swiftRows.set(label, cells);
    }
    const swiftCodes = swiftRows.get('IBAN prefix country code (ISO 3166)') ?? [];
    const cell = (label: string, index: number): string => swiftRows.get(label)?.[index] ?? '';

    it.effect('has BBAN regexps whose counted length equals the IBAN length minus four', () =>
      Effect.sync(() => {
        for (const [, spec] of Record_.toEntries(defaultCountryRegistry.countries)) {
          if (spec.chars === undefined || spec.bbanRegexp === undefined) continue;
          const counted = Arr.reduce(Arr.fromIterable(Str.matchAll(/\{(\d+)\}/g)(spec.bbanRegexp)), 0, (sum, match) => sum + Number(match[1]));
          expect(counted).toBe(spec.chars - 4);
          expect(Str.startsWith('^')(spec.bbanRegexp) && Str.endsWith('$')(spec.bbanRegexp)).toBe(true);
        }
      })
    );

    it.effect('keeps every identifier range in bounds and non-overlapping (BBAN coordinates)', () =>
      Effect.sync(() => {
        const parse = (range: string): readonly [number, number] => {
          const [from, to] = Str.split('-')(range);
          return [Number(from), Number(to)];
        };
        for (const [, spec] of Record_.toEntries(defaultCountryRegistry.countries)) {
          if (spec.chars === undefined) continue;
          const ranges = Arr.map(Arr.filter([spec.bankIdentifier, spec.branchIdentifier, spec.accountIdentifier], Predicate.isNotUndefined), parse);
          for (const [from, to] of ranges) {
            expect(from >= 0 && to < spec.chars - 4 && from <= to).toBe(true);
            for (const [otherFrom, otherTo] of ranges) {
              expect(from === otherFrom && to === otherTo ? true : to < otherFrom || otherTo < from).toBe(true);
            }
          }
        }
      })
    );

    it.effect('flags exactly the countries in the bundled SWIFT text', () =>
      Effect.gen(function* () {
        const specs = yield* getCountrySpecifications();
        const flagged = Arr.filter(Record_.keys(specs), code => specs[code]?.ibanRegistry === true).sort();
        expect(flagged).toEqual([...swiftCodes].sort());
        expect(flagged).toHaveLength(89);
      })
    );

    it.effect('matches the generated country table (registry.txt diff check)', () =>
      Effect.gen(function* () {
        const digestProgram = Effect.gen(function* () {
          const digest = yield* Digest.Digest;
          return yield* digest.digestHex(Digest.sha256, new Uint8Array(readFileSync(new URL('../registry/registry.txt', import.meta.url))));
        });
        const hash = yield* digestProgram.pipe(Effect.provide(Digest.layerWebCrypto));
        const committed = readFileSync(new URL('./data/countrySpecs.ts', import.meta.url), 'utf8');
        expect(committed).toBe(buildCountrySpecsSource(registryText, hash));
      })
    );

    it.effect('extracts the identifiers the SWIFT text defines for every registry example', () =>
      Effect.gen(function* () {
        const sliceAt = (value: string, position: string): string => {
          const [from, to] = Str.split('-')(position);
          return Str.slice(Number(from) - 1, Number(to))(value);
        };
        const positionEnd = (position: string): number => (/^\d+-\d+$/.test(position) ? Number(Str.split('-')(position)[1]) - 1 : -1);
        // Expected account segment derived from the SWIFT text columns alone: the domestic
        // account example located in the IBAN example (trimmed to start after the bank/branch
        // positions when it includes that prefix), else the BBAN remainder after those positions.
        const expectedAccount = (iban: string, bban: string, index: number): string => {
          const prefixEnd = Math.max(
            positionEnd(cell('Bank identifier position within the BBAN', index)),
            positionEnd(cell('Branch identifier position within the BBAN', index))
          );
          const domestic = Str.toUpperCase(Str.replaceAll(/[^A-Za-z0-9]/g, '')(cell('Domestic account number example', index)));
          if (domestic !== '' && domestic !== 'NA') {
            const found = Str.indexOf(domestic)(iban);
            if (Option.isSome(found) && found.value >= 4) {
              const start = found.value - 4;
              const end = start + Str.length(domestic) - 1;
              if (end < Str.length(bban)) return Str.slice(start > prefixEnd ? start : prefixEnd + 1, end + 1)(bban);
            }
          }
          return Str.slice(prefixEnd + 1)(bban);
        };
        for (let index = 0; index < swiftCodes.length; index += 1) {
          const iban = cell('IBAN electronic format example', index);
          const extracted = yield* extractIBAN(Option.some(iban));
          expect(extracted.valid).toBe(true);
          const bban = Str.slice(4)(iban);
          const bankPosition = cell('Bank identifier position within the BBAN', index);
          if (/^\d+-\d+$/.test(bankPosition)) {
            expect(Option.getOrNull(extracted.bankIdentifier)).toBe(sliceAt(bban, bankPosition));
          }
          const branchPosition = cell('Branch identifier position within the BBAN', index);
          if (/^\d+-\d+$/.test(branchPosition)) {
            expect(Option.getOrNull(extracted.branchIdentifier)).toBe(sliceAt(bban, branchPosition));
          }
          expect(Option.getOrNull(extracted.accountNumber)).toBe(expectedAccount(iban, bban, index));
        }
      })
    );
  });
});
