import { describe, expect, it } from '@effect/vitest';
import * as Array from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

import { VCard21FromString, VCard30FromString, VCard40FromString, VCardEntry, VCardFromString, VCardsFromString, parseVCards } from './index.ts';

const decodeAny = Schema.decodeEffect(VCardFromString);
const decodeMany = Schema.decodeEffect(VCardsFromString);
const encodeMany = Schema.encodeEffect(VCardsFromString);
const encodeAny = Schema.encodeEffect(VCardFromString);
const decode21 = Schema.decodeEffect(VCard21FromString);
const decode30Result = Schema.decodeResult(VCard30FromString);
const decode40 = Schema.decodeEffect(VCard40FromString);
const encode40 = Schema.encodeEffect(VCard40FromString);

const join = (...lines: Array<string>): string => Array.join(lines, '\r\n');

const CARD_4_0 = join(
  'BEGIN:VCARD',
  'VERSION:4.0',
  'SOURCE:https://example.com/source',
  'KIND:individual',
  'XML:<a>note</a>',
  'FN:Ada Lovelace',
  'N:Lovelace;Ada;Augusta;Countess;',
  'NICKNAME:Ada,The Enchantress',
  'PHOTO;MEDIATYPE=image/png:https://example.com/ada.png',
  'BDAY:18151210',
  'ANNIVERSARY:18350708',
  'GENDER:F;female',
  'ADR;TYPE=home;PREF=1:;;12 St James Square;London;Greater London;SW1Y 4JH;United Kingdom',
  'TEL;VALUE=text;TYPE=voice:+44 20 7946 0958',
  'EMAIL;TYPE=work;PREF=1:ada@example.com',
  'IMPP:xmpp:ada@example.com',
  'LANG;TYPE=work:en-GB',
  'TZ:Europe/London',
  'GEO:geo:51.5074,-0.1278',
  'TITLE:Mathematician',
  'ROLE:Engineer',
  'LOGO;MEDIATYPE=image/png:https://example.com/logo.png',
  'ORG:Analytical Engines Ltd;Mathematics',
  'MEMBER:urn:uuid:member-1',
  'RELATED;TYPE=friend:urn:uuid:related-1',
  'CATEGORIES:mathematics,computing',
  'NOTE:First programmer.',
  'PRODID:-//Endevops//effect-vcard//EN',
  'REV:2026-12-13T00:00:00Z',
  'SOUND;MEDIATYPE=audio/mpeg:https://example.com/ada.mp3',
  'UID:urn:uuid:1234',
  'CLIENTPIDMAP:1;urn:uuid:1234',
  'URL;TYPE=work:https://example.com/ada',
  'KEY;MEDIATYPE=application/pgp-keys:https://example.com/ada.asc',
  'FBURL:https://example.com/freebusy',
  'CALADRURI:https://example.com/caladr',
  'CALURI:https://example.com/cal',
  'END:VCARD'
);

const CARD_3_0 = join(
  'BEGIN:VCARD',
  'VERSION:3.0',
  'FN:John Doe',
  'N:Doe;John;;;',
  'NICKNAME:Johnny,JD',
  'PHOTO;TYPE=PNG;ENCODING=b:aGVsbG8=',
  'BDAY:1970-01-01',
  'ADR;TYPE=HOME:;;1 Main St;Springfield;IL;62701;USA',
  'LABEL;TYPE=HOME:1 Main St\\nSpringfield',
  'TEL;TYPE=WORK,VOICE:(111) 555-1212',
  'EMAIL;TYPE=INTERNET,HOME:john@example.com',
  'MAILER:Mailer 1.0',
  'TZ:-06:00',
  'GEO:39.95;-75.16',
  'TITLE:Boss',
  'ROLE:Manager',
  'LOGO;TYPE=PNG;ENCODING=b:aGVsbG8=',
  'AGENT:https://example.com/agent.vcf',
  'ORG:Acme Corp;Sales',
  'NOTE:A note',
  'REV:2026-12-13T00:00:00Z',
  'SOUND;TYPE=MP3;ENCODING=b:aGVsbG8=',
  'URL:https://example.com/john',
  'UID:urn:uuid:5678',
  'KEY;TYPE=PGP;ENCODING=b:aGVsbG8=',
  'CLASS:PUBLIC',
  'CATEGORIES:friends,work',
  'PRODID:-//Endevops//EN',
  'SORT-STRING:Doe John',
  'NAME:John card',
  'PROFILE:VCARD',
  'SOURCE:https://example.com/john.vcf',
  'END:VCARD'
);

const CARD_2_1 = join(
  'BEGIN:VCARD',
  'VERSION:2.1',
  'FN:Jane Doe',
  'N:Doe;Jane;;;',
  'TEL;HOME;VOICE:555-0100',
  'ADR;HOME:;;2 Main St;Springfield;IL;62701;USA',
  'URL:https://example.com/jane',
  'PHOTO;JPEG;BASE64:aGVsbG8=',
  'TZ:-06:00',
  'GEO:39.95;-75.16',
  'LOGO;GIF;BASE64:aGVsbG8=',
  'SOUND;WAV;BASE64:aGVsbG8=',
  'KEY;PGP;BASE64:aGVsbG8=',
  'BDAY:19700101',
  'TITLE:Engineer',
  'ROLE:Dev',
  'ORG:Acme;R&D',
  'NOTE:Hello\\, world',
  'REV:20261213T000000Z',
  'UID:jane-1',
  'LABEL;HOME:2 Main St\\nSpringfield',
  'MAILER:Pony Express',
  'AGENT:https://example.com/agent.vcf',
  'END:VCARD'
);

describe('VCardFromString', () => {
  describe('vCard 4.0', () => {
    it.effect('decodes every 4.0 property', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny(CARD_4_0);

        expect(card.version).toBe('4.0');
        expect(card.formattedName).toBe('Ada Lovelace');
        expect(card.name).toEqual({ family: 'Lovelace', given: 'Ada', additional: 'Augusta', prefix: 'Countess', suffix: undefined });
        expect(card.addresses[0]?.street).toBe('12 St James Square');
        expect(card.addresses[0]?.types).toEqual(['home']);
        expect(card.telephones[0]?.value).toBe('+44 20 7946 0958');

        if (card.version !== '4.0') return;
        expect(card.emails[0]?.types).toEqual(['work']);
        expect(card.emails[0]?.pref).toBe(1);
        expect(card.source).toBe('https://example.com/source');
        expect(card.kind).toBe('individual');
        expect(card.xmls[0]?.value).toBe('<a>note</a>');
        expect(card.nicknames[0]?.values).toEqual(['Ada', 'The Enchantress']);
        expect(card.photos[0]?.mediaType).toBe('image/png');
        expect(card.anniversary).toBe('18350708');
        expect(card.gender).toBe('F;female');
        expect(card.impps[0]?.value).toBe('xmpp:ada@example.com');
        expect(card.languages[0]?.types).toEqual(['work']);
        expect(card.timezone).toBe('Europe/London');
        expect(card.geo).toBe('geo:51.5074,-0.1278');
        expect(card.members[0]?.value).toBe('urn:uuid:member-1');
        expect(card.related[0]?.types).toEqual(['friend']);
        expect(card.categories[0]?.values).toEqual(['mathematics', 'computing']);
        expect(card.productId).toBe('-//Endevops//effect-vcard//EN');
        expect(card.clientPidMaps).toEqual(['1;urn:uuid:1234']);
        expect(card.fburl).toBe('https://example.com/freebusy');
        expect(card.caladruri).toBe('https://example.com/caladr');
        expect(card.caluri).toBe('https://example.com/cal');
      })
    );

    it.effect('encodes vCard 4.0 and round-trips', () =>
      Effect.gen(function* () {
        const decoded = yield* decodeAny(CARD_4_0);
        const encoded = yield* encodeAny(decoded);

        expect(String.startsWith('BEGIN:VCARD\r\nVERSION:4.0\r\n')(encoded)).toBe(true);
        expect(encoded).toContain('TEL;VALUE=text;TYPE=voice:+44 20 7946 0958');
        expect(encoded).toContain('EMAIL;TYPE=work;PREF=1:ada@example.com');
        expect(yield* decodeAny(encoded)).toEqual(decoded);
      })
    );

    it.effect('decodes through the 4.0 codec', () =>
      Effect.gen(function* () {
        const card = yield* decode40(CARD_4_0);
        expect(card.version).toBe('4.0');
        expect(yield* decode40(yield* encode40(card))).toEqual(card);
      })
    );
  });

  describe('vCard 3.0', () => {
    it.effect('decodes every 3.0 property', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny(CARD_3_0);

        expect(card.version).toBe('3.0');
        expect(card.formattedName).toBe('John Doe');
        expect(card.telephones[0]?.types).toEqual(['work', 'voice']);
        expect(card.addresses[0]?.postalCode).toBe('62701');

        if (card.version !== '3.0') return;
        expect(card.emails[0]?.types).toEqual(['internet', 'home']);
        expect(card.nicknames[0]?.values).toEqual(['Johnny', 'JD']);
        expect(card.labels[0]?.value).toBe('1 Main St\nSpringfield');
        expect(card.mailer).toBe('Mailer 1.0');
        expect(card.timezone).toBe('-06:00');
        expect(card.geo).toBe('39.95;-75.16');
        expect(card.agents[0]?.value).toBe('https://example.com/agent.vcf');
        expect(card.classification).toBe('PUBLIC');
        expect(card.categories[0]?.values).toEqual(['friends', 'work']);
        expect(card.productId).toBe('-//Endevops//EN');
        expect(card.sortString).toBe('Doe John');
        expect(card.cardName).toBe('John card');
        expect(card.profile).toBe('VCARD');
        expect(card.source).toBe('https://example.com/john.vcf');
      })
    );

    it.effect('encodes vCard 3.0 and round-trips', () =>
      Effect.gen(function* () {
        const decoded = yield* decodeAny(CARD_3_0);
        const encoded = yield* encodeAny(decoded);

        expect(String.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n')(encoded)).toBe(true);
        expect(encoded).toContain('TEL;TYPE=work,voice:(111) 555-1212');
        expect(yield* decodeAny(encoded)).toEqual(decoded);
      })
    );
  });

  describe('vCard 2.1', () => {
    it.effect('decodes every 2.1 property', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny(CARD_2_1);

        expect(card.version).toBe('2.1');
        expect(card.formattedName).toBe('Jane Doe');
        expect(card.telephones[0]?.types).toEqual(['home', 'voice']);
        expect(card.addresses[0]?.locality).toBe('Springfield');
        expect(card.note).toBe('Hello, world');
        expect(card.organization).toBe('Acme');
        expect(card.department).toBe('R&D');

        if (card.version !== '2.1') return;
        expect(card.photos[0]?.types).toEqual(['jpeg', 'base64']);
        expect(card.labels[0]?.types).toEqual(['home']);
        expect(card.mailer).toBe('Pony Express');
        expect(card.agents[0]?.value).toBe('https://example.com/agent.vcf');
      })
    );

    it.effect('encodes vCard 2.1 and round-trips', () =>
      Effect.gen(function* () {
        const decoded = yield* decodeAny(CARD_2_1);
        const encoded = yield* encodeAny(decoded);

        expect(String.startsWith('BEGIN:VCARD\r\nVERSION:2.1\r\n')(encoded)).toBe(true);
        expect(encoded).toContain('TEL;TYPE=home,voice:555-0100');
        expect(yield* decodeAny(encoded)).toEqual(decoded);
      })
    );
  });

  describe('union', () => {
    it.effect('dispatches each format to its own document type', () =>
      Effect.gen(function* () {
        expect((yield* decodeAny(CARD_2_1)).version).toBe('2.1');
        expect((yield* decodeAny(CARD_3_0)).version).toBe('3.0');
        expect((yield* decodeAny(CARD_4_0)).version).toBe('4.0');
      })
    );

    it.effect('rejects a version through another version codec', () =>
      Effect.gen(function* () {
        const error = yield* decode21(CARD_4_0).pipe(Effect.flip);
        expect(error.message).toContain('Expected vCard 2.1, got 4.0');
        expect(Result.isSuccess(decode30Result(CARD_3_0))).toBe(true);
      })
    );
  });

  describe('text syntax', () => {
    it.effect('unfolds folded lines', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada Lo\r\n velace\r\nEND:VCARD');
        expect(card.formattedName).toBe('Ada Lovelace');
      })
    );

    it.effect('composes FN from N when FN is missing', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny('BEGIN:VCARD\r\nVERSION:3.0\r\nN:Doe;John;;Dr.;\r\nEND:VCARD');
        expect(card.formattedName).toBe('Dr. John Doe');
      })
    );

    it.effect('resolves text escapes and restores them on encode', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Escapes\r\nNOTE:a\\,b\\;c\\\\d\\ne\r\nEND:VCARD');

        expect(card.note).toBe('a,b;c\\d\ne');
        expect(yield* encodeAny(card)).toContain('NOTE:a\\,b\\;c\\\\d\\ne');
      })
    );

    it.effect('keeps quoted TYPE values, including commas and colons', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Quoted\r\nTEL;TYPE="voice,home":+1\r\nTEL;TYPE="a:b":123\r\nEND:VCARD');

        expect(card.telephones[0]?.types).toEqual(['voice', 'home']);
        expect(card.telephones[1]?.types).toEqual(['a:b']);
        expect(card.telephones[1]?.value).toBe('123');
      })
    );

    it.effect('folds long lines at 75 octets', () =>
      Effect.gen(function* () {
        const longNote = String.repeat(300)('x');
        const encoded = yield* encodeAny(yield* decodeAny(`BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Fold\r\nNOTE:${longNote}\r\nEND:VCARD`));

        for (const line of String.split(encoded, '\r\n')) expect(line.length).toBeLessThanOrEqual(75);
        expect((yield* decodeAny(encoded)).note).toBe(longNote);
      })
    );
  });

  describe('extensions', () => {
    it.effect('preserves unknown and X- properties in order, with duplicates and parameters', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny(
          join(
            'BEGIN:VCARD',
            'VERSION:3.0',
            'FN:Boulangerie Dupont SA',
            'X-CUSTOM:one',
            'X-VAT-NUMBER:BE 0123.456.749',
            'X-CUSTOM;TYPE=work;X-FLAG=a,b:two',
            'END:VCARD'
          )
        );

        expect(card.extensions).toEqual([
          { name: 'X-CUSTOM', params: [], value: 'one' },
          { name: 'X-VAT-NUMBER', params: [], value: 'BE 0123.456.749' },
          {
            name: 'X-CUSTOM',
            params: [
              { name: 'TYPE', values: ['work'] },
              { name: 'X-FLAG', values: ['a', 'b'] },
            ],
            value: 'two',
          },
        ]);

        const encoded = yield* encodeAny(card);
        expect(encoded).toContain('X-CUSTOM:one\r\nX-VAT-NUMBER:BE 0123.456.749\r\nX-CUSTOM;TYPE=work;X-FLAG=a,b:two\r\n');
        expect(yield* decodeAny(encoded)).toEqual(card);
      })
    );

    it.effect('keeps a property its version does not model as an extension, not a typed field', () =>
      Effect.gen(function* () {
        const card21 = yield* decodeAny('BEGIN:VCARD\r\nVERSION:2.1\r\nFN:Jane Doe\r\nNICKNAME:Janie\r\nEND:VCARD');
        expect(card21.extensions).toEqual([{ name: 'NICKNAME', params: [], value: 'Janie' }]);
        expect(yield* decodeAny(yield* encodeAny(card21))).toEqual(card21);

        const card40 = yield* decodeAny('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada\r\nLABEL;TYPE=home:Somewhere\r\nEND:VCARD');
        expect(card40.extensions).toEqual([{ name: 'LABEL', params: [{ name: 'TYPE', values: ['home'] }], value: 'Somewhere' }]);
      })
    );
  });

  describe('quoted-printable', () => {
    it.effect('decodes a quoted-printable FN on 2.1 and re-emits it quoted-printable', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny('BEGIN:VCARD\r\nVERSION:2.1\r\nFN;ENCODING=QUOTED-PRINTABLE:J=C3=A9r=C3=B4me Doe\r\nEND:VCARD');

        expect(card.formattedName).toBe('Jérôme Doe');
        expect(card.formattedNameEncoding).toBe('QUOTED-PRINTABLE');

        const encoded = yield* encodeAny(card);
        expect(encoded).toContain('FN;ENCODING=QUOTED-PRINTABLE:J=C3=A9r=C3=B4me Doe');
        expect(yield* decodeAny(encoded)).toEqual(card);
      })
    );

    it.effect('resolves quoted-printable soft line breaks while unfolding', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny('BEGIN:VCARD\r\nVERSION:3.0\r\nFN;ENCODING=QUOTED-PRINTABLE:J=C3=A9r=C3=B4me D=\r\n oe\r\nEND:VCARD');
        expect(card.formattedName).toBe('Jérôme Doe');
        expect(yield* decodeAny(yield* encodeAny(card))).toEqual(card);
      })
    );

    it.effect('preserves quoted-printable encoding on entries', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny(
          'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:José\r\nEMAIL;TYPE=WORK;ENCODING=QUOTED-PRINTABLE:jos=C3=A9@example.com\r\nEND:VCARD'
        );

        if (card.version !== '3.0') return;
        expect(card.emails[0]?.value).toBe('josé@example.com');
        expect(card.emails[0]?.encoding).toBe('QUOTED-PRINTABLE');

        const encoded = yield* encodeAny(card);
        expect(encoded).toContain('EMAIL;TYPE=work;ENCODING=QUOTED-PRINTABLE:jos=C3=A9@example.com');
        expect(yield* decodeAny(encoded)).toEqual(card);
      })
    );

    it.effect('round-trips a long quoted-printable value through folding', () =>
      Effect.gen(function* () {
        const encodedNote = `x${String.repeat(40)('=C3=A9')}`;
        const card = yield* decodeAny(`BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Fold\r\nNOTE;ENCODING=QUOTED-PRINTABLE:${encodedNote}\r\nEND:VCARD`);

        expect(card.note).toBe(`x${String.repeat(40)('é')}`);
        const encoded = yield* encodeAny(card);
        for (const line of String.split(encoded, '\r\n')) expect(line.length).toBeLessThanOrEqual(75);
        expect(yield* decodeAny(encoded)).toEqual(card);
      })
    );
  });

  describe('pragmatic version fields', () => {
    it.effect('decodes EMAIL on a 2.1 card as a typed field, not an extension', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny('BEGIN:VCARD\r\nVERSION:2.1\r\nFN:Jane Doe\r\nEMAIL;TYPE=HOME:jane@example.com\r\nEND:VCARD');

        expect(card.version).toBe('2.1');
        if (card.version !== '2.1') return;
        expect(card.emails).toEqual([{ value: 'jane@example.com', types: ['home'], pref: undefined, encoding: undefined }]);
        expect(card.extensions).toEqual([]);

        const encoded = yield* encodeAny(card);
        expect(encoded).toContain('EMAIL;TYPE=home:jane@example.com');
        expect(yield* decodeAny(encoded)).toEqual(card);
      })
    );

    it.effect('decodes LANG on a 3.0 card as a typed field, not an extension', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:John Doe\r\nLANG:en-GB\r\nEND:VCARD');

        expect(card.version).toBe('3.0');
        if (card.version !== '3.0') return;
        expect(card.languages[0]?.value).toBe('en-GB');
        expect(card.extensions).toEqual([]);

        const encoded = yield* encodeAny(card);
        expect(encoded).toContain('LANG:en-GB');
        expect(yield* decodeAny(encoded)).toEqual(card);
      })
    );
  });

  describe('TYPE=PREF', () => {
    it.effect('normalizes TYPE=PREF to pref 1 on 3.0, types unchanged, and stays valid and stable on encode', () =>
      Effect.gen(function* () {
        const card = yield* decodeAny(
          join(
            'BEGIN:VCARD',
            'VERSION:3.0',
            'FN:Elke Peeters',
            'EMAIL;TYPE=WORK;TYPE=PREF:elke@atelier-peeters.example',
            'TEL;TYPE=CELL;TYPE=PREF:tel:+32 470 12 34 56',
            'END:VCARD'
          )
        );

        expect(card.version).toBe('3.0');
        if (card.version !== '3.0') return;
        expect(card.emails[0]?.types).toEqual(['work', 'pref']);
        expect(card.emails[0]?.pref).toBe(1);
        expect(card.telephones[0]?.types).toEqual(['cell', 'pref']);
        expect(card.telephones[0]?.pref).toBe(1);

        const encoded = yield* encodeAny(card);
        // 3.0 has no PREF parameter; TYPE=pref already says rank 1, so no redundant (and invalid there) PREF=1 is written.
        expect(encoded).toContain('EMAIL;TYPE=work,pref:elke@atelier-peeters.example');
        expect(encoded).not.toContain(';PREF=');
        expect(yield* decodeAny(encoded)).toEqual(card);
      })
    );

    it.effect('keeps an explicit PREF over the TYPE=PREF derivation and on 4.0 explicit PREF', () =>
      Effect.gen(function* () {
        const card30 = yield* decodeAny('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:John\r\nEMAIL;TYPE=PREF;PREF=2:john@example.com\r\nEND:VCARD');
        if (card30.version === '3.0') expect(card30.emails[0]?.pref).toBe(2);
        // 3.0 has no PREF parameter and carries only preferred/not-preferred, so the rank collapses to TYPE=pref on encode.
        const encoded30 = yield* encodeAny(card30);
        expect(encoded30).toContain('EMAIL;TYPE=pref:john@example.com');
        expect(encoded30).not.toContain(';PREF=');
        const roundTripped30 = yield* decodeAny(encoded30);
        if (roundTripped30.version === '3.0') expect(roundTripped30.emails[0]?.pref).toBe(1);

        const card40 = yield* decodeAny('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada\r\nEMAIL;TYPE=work;PREF=1:ada@example.com\r\nEND:VCARD');
        if (card40.version === '4.0') expect(card40.emails[0]?.pref).toBe(1);
        const encoded40 = yield* encodeAny(card40);
        expect(encoded40).toContain('EMAIL;TYPE=work;PREF=1:ada@example.com');
        expect(encoded40).not.toContain('TYPE=pref');
      })
    );

    it.effect('encodes 4.0 preference as PREF= and never TYPE=pref, with or without a pref type', () =>
      Effect.gen(function* () {
        const withType = yield* decodeAny(join('BEGIN:VCARD', 'VERSION:4.0', 'FN:Ada', 'EMAIL;TYPE=pref;PREF=1:ada@example.com', 'END:VCARD'));
        if (withType.version === '4.0') {
          expect(withType.emails[0]?.types).toEqual(['pref']);
          expect(withType.emails[0]?.pref).toBe(1);
        }
        const encodedWithType = yield* encodeAny(withType);
        expect(encodedWithType).toContain('EMAIL;PREF=1:ada@example.com');
        expect(encodedWithType).not.toContain('TYPE=pref');
        const roundTripped = yield* decodeAny(encodedWithType);
        if (roundTripped.version === '4.0') {
          expect(roundTripped.emails[0]?.types).toEqual([]);
          expect(roundTripped.emails[0]?.pref).toBe(1);
        }
        expect(yield* encodeAny(roundTripped)).toBe(encodedWithType);

        const typeOnly = yield* decodeAny(join('BEGIN:VCARD', 'VERSION:4.0', 'FN:Ada', 'EMAIL;TYPE=work,pref:ada@example.com', 'END:VCARD'));
        if (typeOnly.version === '4.0') {
          expect(typeOnly.emails[0]?.types).toEqual(['work', 'pref']);
          expect(typeOnly.emails[0]?.pref).toBe(1);
        }
        const encodedTypeOnly = yield* encodeAny(typeOnly);
        expect(encodedTypeOnly).toContain('EMAIL;TYPE=work;PREF=1:ada@example.com');
        expect(encodedTypeOnly).not.toContain('TYPE=pref');
        expect(encodedTypeOnly).not.toContain(',pref');

        const plain = yield* decodeAny(join('BEGIN:VCARD', 'VERSION:4.0', 'FN:Ada', 'EMAIL;PREF=1:ada@example.com', 'END:VCARD'));
        const encodedPlain = yield* encodeAny(plain);
        expect(encodedPlain).toContain('EMAIL;PREF=1:ada@example.com');
        expect(encodedPlain).not.toContain('TYPE=pref');
      })
    );

    it.effect('normalizes a PREF= parameter to TYPE=PREF on 3.0 and 2.1 encode', () =>
      Effect.gen(function* () {
        const card30 = yield* decodeAny(join('BEGIN:VCARD', 'VERSION:3.0', 'FN:John', 'EMAIL;TYPE=work;PREF=1:john@example.com', 'END:VCARD'));
        if (card30.version === '3.0') {
          expect(card30.emails[0]?.types).toEqual(['work']);
          expect(card30.emails[0]?.pref).toBe(1);
        }
        const encoded30 = yield* encodeAny(card30);
        expect(encoded30).toContain('EMAIL;TYPE=work,pref:john@example.com');
        expect(encoded30).not.toContain(';PREF=');
        const roundTripped30 = yield* decodeAny(encoded30);
        if (roundTripped30.version === '3.0') expect(roundTripped30.emails[0]?.pref).toBe(1);
        expect(yield* encodeAny(roundTripped30)).toBe(encoded30);

        const card21 = yield* decodeAny(join('BEGIN:VCARD', 'VERSION:2.1', 'FN:Jane', 'EMAIL;TYPE=WORK;PREF=1:jane@example.com', 'END:VCARD'));
        const encoded21 = yield* encodeAny(card21);
        expect(encoded21).toContain('EMAIL;TYPE=work,pref:jane@example.com');
        expect(encoded21).not.toContain(';PREF=');
        const roundTripped21 = yield* decodeAny(encoded21);
        if (roundTripped21.version === '2.1') expect(roundTripped21.emails[0]?.pref).toBe(1);
        expect(yield* encodeAny(roundTripped21)).toBe(encoded21);

        const legacy21 = yield* decodeAny(
          join('BEGIN:VCARD', 'VERSION:2.1', 'FN:Jane', 'EMAIL;TYPE=WORK;TYPE=PREF:jane@example.com', 'TEL;PREF;HOME:555-0100', 'END:VCARD')
        );
        if (legacy21.version === '2.1') {
          expect(legacy21.emails[0]?.types).toEqual(['work', 'pref']);
          expect(legacy21.emails[0]?.pref).toBe(1);
          expect(legacy21.telephones[0]?.types).toEqual(['pref', 'home']);
          expect(legacy21.telephones[0]?.pref).toBe(1);
        }
        const encodedLegacy21 = yield* encodeAny(legacy21);
        expect(encodedLegacy21).toContain('EMAIL;TYPE=work,pref:jane@example.com');
        expect(encodedLegacy21).toContain('TEL;TYPE=pref,home:555-0100');
        expect(encodedLegacy21).not.toContain(';PREF=');
        expect(yield* decodeAny(encodedLegacy21)).toEqual(legacy21);
      })
    );

    it.effect('rejects out-of-range PREF values at decode; the RFC 6350 range is 1-100', () =>
      Effect.gen(function* () {
        const zero = yield* decodeAny(join('BEGIN:VCARD', 'VERSION:4.0', 'FN:Ada', 'EMAIL;TYPE=work;PREF=0:ada@example.com', 'END:VCARD'));
        if (zero.version === '4.0') expect(zero.emails[0]?.pref).toBeUndefined();
        const encodedZero = yield* encodeAny(zero);
        expect(encodedZero).not.toContain('PREF=');
        expect(encodedZero).not.toContain('TYPE=pref');

        const tooLarge = yield* decodeAny(join('BEGIN:VCARD', 'VERSION:4.0', 'FN:Ada', 'EMAIL;PREF=101:ada@example.com', 'END:VCARD'));
        if (tooLarge.version === '4.0') expect(tooLarge.emails[0]?.pref).toBeUndefined();

        const boundary = yield* decodeAny(join('BEGIN:VCARD', 'VERSION:4.0', 'FN:Ada', 'EMAIL;PREF=100:ada@example.com', 'END:VCARD'));
        if (boundary.version === '4.0') expect(boundary.emails[0]?.pref).toBe(100);
        expect(yield* encodeAny(boundary)).toContain('EMAIL;PREF=100:ada@example.com');

        // An invalid explicit PREF is discarded, so a TYPE=pref spelling still carries rank 1.
        const discarded = yield* decodeAny(join('BEGIN:VCARD', 'VERSION:4.0', 'FN:Ada', 'EMAIL;TYPE=pref;PREF=0:ada@example.com', 'END:VCARD'));
        if (discarded.version === '4.0') expect(discarded.emails[0]?.pref).toBe(1);
      })
    );

    it.effect('the entry schema rejects an out-of-range pref in a hand-built document', () =>
      Effect.gen(function* () {
        const decodeEntry = Schema.decodeResult(VCardEntry);
        expect(Result.isFailure(decodeEntry({ value: 'ada@example.com', types: [], pref: 0 }))).toBe(true);
        expect(Result.isFailure(decodeEntry({ value: 'ada@example.com', types: [], pref: 101 }))).toBe(true);
        expect(Result.isSuccess(decodeEntry({ value: 'ada@example.com', types: [], pref: 100 }))).toBe(true);
      })
    );
  });

  describe('multi-card files', () => {
    const COMPANY_3_0 = join(
      'BEGIN:VCARD',
      'VERSION:3.0',
      'N:;Boulangerie Dupont SA;;;',
      'FN:Boulangerie Dupont SA',
      'EMAIL;TYPE=WORK;TYPE=PREF:compta@boulangerie-dupont.example',
      'X-VAT-NUMBER:BE 0123.456.749',
      'END:VCARD'
    );
    const INDIVIDUAL_4_0 = join('BEGIN:VCARD', 'VERSION:4.0', 'FN:Hugo Moreau', 'EMAIL;PREF=1;TYPE=work:hugo.moreau@example.com', 'END:VCARD');

    it.effect('decodes a concatenated 3.0 company and 4.0 individual card', () =>
      Effect.gen(function* () {
        const result = yield* decodeMany(`${COMPANY_3_0}\r\n${INDIVIDUAL_4_0}`);

        expect(result.issues).toEqual([]);
        expect(result.cards).toHaveLength(2);
        expect(result.cards[0]?.version).toBe('3.0');
        expect(result.cards[0]?.extensions).toEqual([{ name: 'X-VAT-NUMBER', params: [], value: 'BE 0123.456.749' }]);
        expect(result.cards[1]?.version).toBe('4.0');
        expect(result.cards[1]?.formattedName).toBe('Hugo Moreau');

        const encoded = yield* encodeMany(result);
        expect(String.split(encoded, 'BEGIN:VCARD')).toHaveLength(3);
        expect(yield* decodeMany(encoded)).toEqual(result);
      })
    );

    it.effect('keeps good cards and reports a broken card as an issue with its line and index', () =>
      Effect.gen(function* () {
        const broken = join('BEGIN:VCARD', 'VERSION:3.0', 'END:VCARD');
        const result = yield* decodeMany(`${COMPANY_3_0}\r\n${broken}`);

        expect(result.cards).toHaveLength(1);
        expect(result.cards[0]?.formattedName).toBe('Boulangerie Dupont SA');
        expect(result.issues).toHaveLength(1);
        expect(result.issues[0]?.message).toContain('Missing FN property');
        expect(result.issues[0]?.cardIndex).toBe(1);
        expect(result.issues[0]?.line).toBe(8);
      })
    );

    it.effect('yields zero cards plus issues for a non-vCard file and for an empty file', () =>
      Effect.gen(function* () {
        const notACard = yield* decodeMany('This file is not a vCard.\r\nSelect it to check the toast.\r\n');
        expect(notACard.cards).toEqual([]);
        expect(notACard.issues.length).toBeGreaterThan(0);
        expect(notACard.issues[0]?.line).toBe(1);

        const empty = yield* decodeMany('');
        expect(empty.cards).toEqual([]);
        expect(empty.issues).toEqual([{ message: 'No vCard block found.', line: undefined, cardIndex: undefined }]);

        expect(parseVCards('nope').cards).toEqual([]);
      })
    );
  });

  describe('errors', () => {
    it.effect('reports every problem it finds', () =>
      Effect.gen(function* () {
        const error = yield* decodeAny('BEGIN:VCARD\r\nVERSION:5.0\r\nEND:VCARD').pipe(Effect.flip);
        expect(error.message).toContain('Unsupported vCard version "5.0"');
        expect(error.message).toContain('Missing FN property');
      })
    );

    it.effect('rejects content without a card', () =>
      Effect.gen(function* () {
        const error = yield* decodeAny('FN:Ada').pipe(Effect.flip);
        expect(error.message).toContain('appears before BEGIN:VCARD');
        expect(error.message).toContain('Missing BEGIN:VCARD');
      })
    );

    it.effect('rejects a second card', () =>
      Effect.gen(function* () {
        const error = yield* decodeAny(`${CARD_4_0}\r\n${CARD_4_0}`).pipe(Effect.flip);
        expect(error.message).toContain('only one vCard is supported');
      })
    );

    it.effect('rejects a missing END', () =>
      Effect.gen(function* () {
        const error = yield* decodeAny('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada').pipe(Effect.flip);
        expect(error.message).toContain('Missing END:VCARD');
      })
    );
  });
});
