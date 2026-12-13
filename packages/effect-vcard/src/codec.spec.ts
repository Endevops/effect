import { describe, expect, it } from '@effect/vitest';
import { Array, Effect, Schema, String } from 'effect';

import { ContactFromVCard } from './index.ts';

const decode = Schema.decodeEffect(ContactFromVCard);
const encode = Schema.encodeEffect(ContactFromVCard);

const CARD_4_0 = Array.join(
  [
    'BEGIN:VCARD',
    'VERSION:4.0',
    'FN:Ada Lovelace',
    'N:Lovelace;Ada;Augusta;Countess;',
    'NICKNAME:Ada,The Enchantress of Number',
    'ORG:Analytical Engines Ltd;Mathematics',
    'TITLE:Mathematician',
    'ROLE:Engineer',
    'EMAIL;TYPE=work;PREF=1:ada@example.com',
    'EMAIL;TYPE=home:ada@home.example',
    'TEL;VALUE=text;TYPE=voice:tel:+44 20 7946 0958',
    'ADR;TYPE=home;PREF=1:;;12 St James Square;London;Greater London;SW1Y 4JH;United Kingdom',
    'URL;TYPE=work:https://example.com/ada',
    'IMPP:xmpp:ada@example.com',
    'PHOTO;MEDIATYPE=image/png:https://example.com/ada.png',
    'UID:urn:uuid:1234',
    'REV:2026-12-13T00:00:00Z',
    'BDAY:18151210',
    'NOTE:First programmer.\\nWrote notes on the Analytical Engine.',
    'END:VCARD',
  ],
  '\r\n'
);

describe('ContactFromVCard', () => {
  describe('vCard 4.0', () => {
    it.effect('decodes a vCard 4.0 contact', () =>
      Effect.gen(function* () {
        const contact = yield* decode(CARD_4_0);

        expect(contact.formattedName).toBe('Ada Lovelace');
        expect(contact.name).toEqual({ family: 'Lovelace', given: 'Ada', additional: 'Augusta', prefix: 'Countess', suffix: undefined });
        expect(contact.nicknames).toEqual(['Ada', 'The Enchantress of Number']);
        expect(contact.organization).toBe('Analytical Engines Ltd');
        expect(contact.department).toBe('Mathematics');
        expect(contact.title).toBe('Mathematician');
        expect(contact.role).toBe('Engineer');
        expect(contact.emails).toEqual([
          { value: 'ada@example.com', types: ['work'], pref: 1 },
          { value: 'ada@home.example', types: ['home'], pref: undefined },
        ]);
        expect(contact.phones).toEqual([{ value: '+44 20 7946 0958', types: ['voice'], pref: undefined }]);
        expect(contact.addresses).toEqual([
          {
            poBox: undefined,
            extended: undefined,
            street: '12 St James Square',
            locality: 'London',
            region: 'Greater London',
            postalCode: 'SW1Y 4JH',
            country: 'United Kingdom',
            types: ['home'],
            pref: 1,
          },
        ]);
        expect(contact.urls).toEqual([{ value: 'https://example.com/ada', types: ['work'], pref: undefined }]);
        expect(contact.impps).toEqual([{ value: 'xmpp:ada@example.com', types: [], pref: undefined }]);
        expect(contact.photos).toEqual([{ value: 'https://example.com/ada.png', mediaType: 'image/png', types: [], pref: undefined }]);
        expect(contact.uid).toBe('urn:uuid:1234');
        expect(contact.rev).toBe('2026-12-13T00:00:00Z');
        expect(contact.birthday).toBe('18151210');
        expect(contact.note).toBe('First programmer.\nWrote notes on the Analytical Engine.');
      })
    );

    it.effect('encodes a vCard 4.0 contact', () =>
      Effect.gen(function* () {
        const encoded = yield* encode(yield* decode(CARD_4_0));
        const unfolded = String.replaceAll(/\r\n[ \t]/g, '')(encoded);

        expect(String.startsWith('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada Lovelace\r\n')(encoded)).toBe(true);
        expect(String.endsWith('END:VCARD\r\n')(encoded)).toBe(true);
        expect(unfolded).toContain('N:Lovelace;Ada;Augusta;Countess;');
        expect(unfolded).toContain('NICKNAME:Ada,The Enchantress of Number');
        expect(unfolded).toContain('ORG:Analytical Engines Ltd;Mathematics');
        expect(unfolded).toContain('EMAIL;TYPE=work;PREF=1:ada@example.com');
        expect(unfolded).toContain('TEL;VALUE=text;TYPE=voice:+44 20 7946 0958');
        expect(unfolded).toContain('ADR;TYPE=home;PREF=1:;;12 St James Square;London;Greater London;SW1Y 4JH;United Kingdom');
        expect(unfolded).toContain('PHOTO;MEDIATYPE=image/png:https://example.com/ada.png');
        expect(unfolded).toContain('NOTE:First programmer.\\nWrote notes on the Analytical Engine.');
      })
    );

    it.effect('round-trips a contact through vCard text', () =>
      Effect.gen(function* () {
        const decoded = yield* decode(CARD_4_0);
        expect(yield* decode(yield* encode(decoded))).toEqual(decoded);
      })
    );

    it.effect('unfolds folded lines', () =>
      Effect.gen(function* () {
        const contact = yield* decode('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada Lo\r\n velace\r\nEND:VCARD');
        expect(contact.formattedName).toBe('Ada Lovelace');
      })
    );

    it.effect('resolves text escapes and restores them on encode', () =>
      Effect.gen(function* () {
        const contact = yield* decode('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Escapes\r\nNOTE:a\\,b\\;c\\\\d\\ne\r\nEND:VCARD');

        expect(contact.note).toBe('a,b;c\\d\ne');
        expect(yield* encode(contact)).toContain('NOTE:a\\,b\\;c\\\\d\\ne');
        expect((yield* decode(yield* encode(contact))).note).toBe('a,b;c\\d\ne');
      })
    );

    it.effect('keeps quoted TYPE values, including commas and colons', () =>
      Effect.gen(function* () {
        const contact = yield* decode('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Quoted\r\nTEL;TYPE="voice,home":+1\r\nTEL;TYPE="a:b":123\r\nEND:VCARD');

        expect(contact.phones[0]?.types).toEqual(['voice', 'home']);
        expect(contact.phones[1]?.types).toEqual(['a:b']);
        expect(contact.phones[1]?.value).toBe('123');
      })
    );

    it.effect('folds long lines at 75 octets', () =>
      Effect.gen(function* () {
        const longNote = String.repeat(300)('x');
        const encoded = yield* encode(yield* decode(`BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Fold\r\nNOTE:${longNote}\r\nEND:VCARD`));

        for (const line of String.split(encoded, '\r\n')) expect(line.length).toBeLessThanOrEqual(75);
        expect((yield* decode(encoded)).note).toBe(longNote);
      })
    );
  });

  describe('vCard 3.0', () => {
    it.effect('decodes vCard 3.0', () =>
      Effect.gen(function* () {
        const contact = yield* decode(
          Array.join(
            [
              'BEGIN:VCARD',
              'VERSION:3.0',
              'N:Doe;John;;;',
              'FN:John Doe',
              'EMAIL;TYPE=INTERNET,HOME:john@example.com',
              'TEL;TYPE=WORK,VOICE:(111) 555-1212',
              'END:VCARD',
            ],
            '\r\n'
          )
        );

        expect(contact.formattedName).toBe('John Doe');
        expect(contact.emails).toEqual([{ value: 'john@example.com', types: ['internet', 'home'], pref: undefined }]);
        expect(contact.phones).toEqual([{ value: '(111) 555-1212', types: ['work', 'voice'], pref: undefined }]);
        expect(yield* encode(contact)).toContain('VERSION:4.0');
      })
    );

    it.effect('composes FN from N when FN is missing', () =>
      Effect.gen(function* () {
        const contact = yield* decode('BEGIN:VCARD\r\nVERSION:3.0\r\nN:Doe;John;;Dr.;\r\nEND:VCARD');
        expect(contact.formattedName).toBe('Dr. John Doe');
      })
    );
  });

  describe('vCard 2.1', () => {
    it.effect('decodes vCard 2.1 bare TYPE parameters', () =>
      Effect.gen(function* () {
        const contact = yield* decode(
          Array.join(
            ['BEGIN:VCARD', 'VERSION:2.1', 'N:Doe;Jane', 'FN:Jane Doe', 'TEL;HOME;VOICE:555-0100', 'EMAIL;INTERNET:jane@example.com', 'END:VCARD'],
            '\r\n'
          )
        );

        expect(contact.name).toEqual({ family: 'Doe', given: 'Jane', additional: undefined, prefix: undefined, suffix: undefined });
        expect(contact.phones).toEqual([{ value: '555-0100', types: ['home', 'voice'], pref: undefined }]);
        expect(contact.emails).toEqual([{ value: 'jane@example.com', types: ['internet'], pref: undefined }]);
      })
    );
  });

  describe('errors', () => {
    it.effect('reports every problem it finds', () =>
      Effect.gen(function* () {
        const error = yield* decode('BEGIN:VCARD\r\nVERSION:5.0\r\nEND:VCARD').pipe(Effect.flip);
        expect(error.message).toContain('Unsupported vCard version "5.0"');
        expect(error.message).toContain('Missing FN property');
      })
    );

    it.effect('rejects content without a card', () =>
      Effect.gen(function* () {
        const error = yield* decode('FN:Ada').pipe(Effect.flip);
        expect(error.message).toContain('appears before BEGIN:VCARD');
        expect(error.message).toContain('Missing BEGIN:VCARD');
      })
    );

    it.effect('rejects a second card', () =>
      Effect.gen(function* () {
        const error = yield* decode('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:A\r\nEND:VCARD\r\nBEGIN:VCARD\r\nVERSION:4.0\r\nFN:B\r\nEND:VCARD').pipe(
          Effect.flip
        );
        expect(error.message).toContain('only one vCard is supported');
      })
    );

    it.effect('rejects a missing END', () =>
      Effect.gen(function* () {
        const error = yield* decode('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada').pipe(Effect.flip);
        expect(error.message).toContain('Missing END:VCARD');
      })
    );
  });
});
