/**
 * @description The public codec: vCard text on one side, a {@link Contact} on the other.
 */
import { Effect, Schema, SchemaGetter, SchemaIssue } from 'effect';

import { Contact } from './schema.ts';
import { formatVCard, parseVCard } from './vcard.ts';

/**
 * @description A `Schema` whose `Encoded` is vCard text and whose `Type` is {@link Contact}.
 *
 * Decode with any `Schema.decode*` function: it accepts vCard 2.1, 3.0 and 4.0 content and reports every problem it finds as a `SchemaIssue`. Encode
 * with any `Schema.encode*` function: it always writes vCard 4.0.
 *
 * @example
 *   ```typescript
 *   import { ContactFromVCard } from '@endevops/effect-vcard';
 *   import { Schema } from 'effect';
 *
 *   const contact = Schema.decodeSync(ContactFromVCard)('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada Lovelace\r\nEND:VCARD');
 *   const text = Schema.encodeSync(ContactFromVCard)(contact);
 *   ```;
 */
export const ContactFromVCard = Schema.String.pipe(
  Schema.decodeTo(Contact, {
    decode: SchemaGetter.transformEffect((input: string, parseOptions) =>
      Effect.fromResult(parseVCard(input)).pipe(Effect.mapError(message => new SchemaIssue.InvalidValue({ message }, input, parseOptions)))
    ),
    encode: SchemaGetter.transform((contact: typeof Contact.Encoded) => formatVCard(contact)),
  })
);
