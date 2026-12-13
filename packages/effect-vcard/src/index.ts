/**
 * @description `@endevops/effect-vcard` - a vCard codec for Effect.
 *
 * Decodes vCard 2.1, 3.0 and 4.0 content into a typed `Contact` and encodes it back as vCard 4.0, through one round-trip `Schema`.
 *
 * @example
 *   ```ts
 *   import { ContactFromVCard } from '@endevops/effect-vcard';
 *   import { Schema } from 'effect';
 *
 *   const contact = Schema.decodeSync(ContactFromVCard)('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada Lovelace\r\nEND:VCARD');
 *   const text = Schema.encodeSync(ContactFromVCard)(contact);
 *   ```;
 */
export { ContactFromVCard } from './codec.ts';
export * from './schema.ts';
