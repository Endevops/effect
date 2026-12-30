/**
 * @description The public codecs: one per vCard version, a union codec that decodes any supported format, and a plural codec for multi-card files
 * with partial success.
 */

import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import * as SchemaGetter from 'effect/SchemaGetter';
import * as SchemaIssue from 'effect/SchemaIssue';

import {
  formatVCard,
  formatVCard21,
  formatVCard30,
  formatVCard40,
  formatVCards,
  parseVCard,
  parseVCard21,
  parseVCard30,
  parseVCard40,
  parseVCards,
} from './documents.ts';
import { VCard, VCard21, VCard30, VCard40, VCardImportResult } from './schema.ts';

/**
 * @description A `Schema` from vCard 2.1 text to a {@link VCard21}, and back.
 */
export const VCard21FromString = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.decodeTo(VCard21, {
    decode: /*@__PURE__*/ SchemaGetter.transformEffect((input: string, parseOptions) =>
      parseVCard21(input).pipe(Effect.mapError(message => new SchemaIssue.InvalidValue({ message }, input, parseOptions)))
    ),
    encode: /*@__PURE__*/ SchemaGetter.transform((card: typeof VCard21.Encoded) => formatVCard21(card)),
  })
);

/**
 * @description A `Schema` from vCard 3.0 text to a {@link VCard30}, and back.
 */
export const VCard30FromString = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.decodeTo(VCard30, {
    decode: /*@__PURE__*/ SchemaGetter.transformEffect((input: string, parseOptions) =>
      parseVCard30(input).pipe(Effect.mapError(message => new SchemaIssue.InvalidValue({ message }, input, parseOptions)))
    ),
    encode: /*@__PURE__*/ SchemaGetter.transform((card: typeof VCard30.Encoded) => formatVCard30(card)),
  })
);

/**
 * @description A `Schema` from vCard 4.0 text to a {@link VCard40}, and back.
 */
export const VCard40FromString = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.decodeTo(VCard40, {
    decode: /*@__PURE__*/ SchemaGetter.transformEffect((input: string, parseOptions) =>
      parseVCard40(input).pipe(Effect.mapError(message => new SchemaIssue.InvalidValue({ message }, input, parseOptions)))
    ),
    encode: /*@__PURE__*/ SchemaGetter.transform((card: typeof VCard40.Encoded) => formatVCard40(card)),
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
export const VCardFromString = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.decodeTo(VCard, {
    decode: /*@__PURE__*/ SchemaGetter.transformEffect((input: string, parseOptions) =>
      parseVCard(input).pipe(Effect.mapError(message => new SchemaIssue.InvalidValue({ message }, input, parseOptions)))
    ),
    encode: /*@__PURE__*/ SchemaGetter.transform((card: typeof VCard.Encoded) => formatVCard(card)),
  })
);

/**
 * @description A `Schema` from a possibly multi-card file to a {@link VCardImportResult}: every `BEGIN:VCARD` block decoded independently, good cards
 * in `cards` and one issue per malformed card (or stray line) in `issues`, never failing the file. Encoding writes the cards back as one concatenated
 * multi-card file; issues are not written.
 *
 * @example
 *   ```typescript
 *   import { VCardsFromString } from '@endevops/effect-vcard';
 *   import { Schema } from 'effect';
 *
 *   const result = Schema.decodeSync(VCardsFromString)(fileText);
 *   // result.cards holds every card that decoded; result.issues the rest
 *   ```;
 */
export const VCardsFromString = /*@__PURE__*/ Schema.String.pipe(
  /*@__PURE__*/ Schema.decodeTo(VCardImportResult, {
    decode: /*@__PURE__*/ SchemaGetter.transformEffect((input: string) => Effect.succeed(parseVCards(input))),
    encode: /*@__PURE__*/ SchemaGetter.transform((result: typeof VCardImportResult.Encoded) => formatVCards(result.cards)),
  })
);
