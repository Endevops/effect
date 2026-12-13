/**
 * @description The public codecs: one per vCard version, plus the union codec that decodes any supported format.
 */
import type { Result } from 'effect';

import { Effect, Schema, SchemaGetter, SchemaIssue } from 'effect';

import { formatVCard, formatVCard21, formatVCard30, formatVCard40, parseVCard, parseVCard21, parseVCard30, parseVCard40 } from './documents.ts';
import { VCard, VCard21, VCard30, VCard40 } from './schema.ts';

const fromString = <A>(parse: (input: string) => Result.Result<A, string>) =>
  SchemaGetter.transformEffect((input: string, parseOptions) =>
    Effect.fromResult(parse(input)).pipe(Effect.mapError(message => new SchemaIssue.InvalidValue({ message }, input, parseOptions)))
  );

/**
 * @description A `Schema` from vCard 2.1 text to a {@link VCard21}, and back.
 */
export const VCard21FromString = Schema.String.pipe(
  Schema.decodeTo(VCard21, {
    decode: fromString(parseVCard21),
    encode: SchemaGetter.transform((card: typeof VCard21.Encoded) => formatVCard21(card)),
  })
);

/**
 * @description A `Schema` from vCard 3.0 text to a {@link VCard30}, and back.
 */
export const VCard30FromString = Schema.String.pipe(
  Schema.decodeTo(VCard30, {
    decode: fromString(parseVCard30),
    encode: SchemaGetter.transform((card: typeof VCard30.Encoded) => formatVCard30(card)),
  })
);

/**
 * @description A `Schema` from vCard 4.0 text to a {@link VCard40}, and back.
 */
export const VCard40FromString = Schema.String.pipe(
  Schema.decodeTo(VCard40, {
    decode: fromString(parseVCard40),
    encode: SchemaGetter.transform((card: typeof VCard40.Encoded) => formatVCard40(card)),
  })
);

/**
 * @description A `Schema` from any supported vCard text to the {@link VCard} union, dispatching on `VERSION`, and back to text in the document's own
 * version.
 *
 * @example
 *   ```typescript
 *   import { VCardFromString } from '@endevops/effect-vcard';
 *   import { Schema } from 'effect';
 *
 *   const card = Schema.decodeSync(VCardFromString)('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada Lovelace\r\nEND:VCARD');
 *   // card.version is '4.0'
 *
 *   const text = Schema.encodeSync(VCardFromString)(card);
 *   ```;
 */
export const VCardFromString = Schema.String.pipe(
  Schema.decodeTo(VCard, { decode: fromString(parseVCard), encode: SchemaGetter.transform((card: typeof VCard.Encoded) => formatVCard(card)) })
);
