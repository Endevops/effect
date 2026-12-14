/**
 * @description `@endevops/effect-vcard` - vCard document codecs for Effect.
 *
 * One schema per version (2.1, 3.0, 4.0), the union they form, a codec per version plus a union codec that decodes any supported format, and a plural
 * codec that imports a whole multi-card file with partial success.
 *
 * @example
 *   ```ts
 *   import { VCardFromString } from '@endevops/effect-vcard';
 *   import { Schema } from 'effect';
 *
 *   const card = Schema.decodeSync(VCardFromString)('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada Lovelace\r\nEND:VCARD');
 *   const text = Schema.encodeSync(VCardFromString)(card);
 *   ```;
 */
export { VCard21FromString, VCard30FromString, VCard40FromString, VCardFromString, VCardsFromString } from './codec.ts';
export { formatVCards, parseVCards } from './documents.ts';
export * from './schema.ts';
