/**
 * @description The vCard document model: shared value classes, one schema per vCard version, and the union that covers all of them.
 *
 * The version schemas carry the properties their version defines, tagged with a `version` literal, so `Schema.Union` tells them apart (plus small,
 * documented deviations for import compatibility: `EMAIL` on 2.1 and `LANG` on 3.0). Parameters are preserved as `TYPE`, `PREF` and `MEDIATYPE` where
 * a property repeats; single-valued text properties keep just their value. Every property a version document does not model is kept, in order, as a
 * {@link VCardExtension}.
 */

import * as Schema from 'effect/Schema';

// A PREF rank: the RFC 6350 range 1-100. Text decoding enforces the same range (an out-of-range PREF parameter reads as no preference); this schema
// rejects an out-of-range rank in a hand-built document.
const Pref = /*@__PURE__*/ Schema.Int.check(/*@__PURE__*/ Schema.isBetween({ minimum: 1, maximum: 100 }));

/**
 * @description A property value that can repeat (email, phone, URL, IMPP, ...), with its vCard `TYPE` values and optional `PREF` rank.
 */
export class VCardEntry
  extends /*@__PURE__*/ Schema.Opaque<VCardEntry, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      /**
       * @description The value, with vCard text escapes resolved.
       */
      value: Schema.String,
      /**
       * @description The `TYPE` parameter values, lowercased, e.g. `["work", "voice"]`.
       */
      types: /*@__PURE__*/ Schema.Array(Schema.String),
      /**
       * @description The `PREF` parameter: 1-100, where 1 is the most preferred value.
       */
      pref: /*@__PURE__*/ Schema.optional(Pref),
      /**
       * @description The `ENCODING` parameter when the value was quoted-printable and decoded, e.g. `QUOTED-PRINTABLE` (2.1/3.0 only).
       */
      encoding: /*@__PURE__*/ Schema.optional(Schema.String),
    })
  ) {}

/**
 * @description A media property (`PHOTO`, `LOGO`, `SOUND`, `KEY`): a URI, a `data:` URI or a legacy inline payload.
 */
export class VCardMedia
  extends /*@__PURE__*/ Schema.Opaque<VCardMedia, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      /**
       * @description The URI, `data:` URI or legacy inline payload.
       */
      value: Schema.String,
      /**
       * @description The `MEDIATYPE` parameter (vCard 4.0), e.g. `image/jpeg`.
       */
      mediaType: /*@__PURE__*/ Schema.optional(Schema.String),
      /**
       * @description The `TYPE` parameter values, lowercased. Legacy cards put the media format here, e.g. `["jpeg"]`.
       */
      types: /*@__PURE__*/ Schema.Array(Schema.String),
      /**
       * @description The `PREF` parameter: 1-100, where 1 is the most preferred value.
       */
      pref: /*@__PURE__*/ Schema.optional(Pref),
      /**
       * @description The `ENCODING` parameter when the value was quoted-printable and decoded, e.g. `QUOTED-PRINTABLE` (2.1/3.0 only).
       */
      encoding: /*@__PURE__*/ Schema.optional(Schema.String),
    })
  ) {}

/**
 * @description A list-valued property (`NICKNAME`, `CATEGORIES`): the comma-separated values of one occurrence, with its parameters.
 */
export class VCardTextList
  extends /*@__PURE__*/ Schema.Opaque<VCardTextList, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      /**
       * @description The individual list items, unescaped.
       */
      values: /*@__PURE__*/ Schema.Array(Schema.String),
      /**
       * @description The `TYPE` parameter values, lowercased.
       */
      types: /*@__PURE__*/ Schema.Array(Schema.String),
      /**
       * @description The `PREF` parameter: 1-100, where 1 is the most preferred value.
       */
      pref: /*@__PURE__*/ Schema.optional(Pref),
      /**
       * @description The `ENCODING` parameter when the value was quoted-printable and decoded, e.g. `QUOTED-PRINTABLE` (2.1/3.0 only).
       */
      encoding: /*@__PURE__*/ Schema.optional(Schema.String),
    })
  ) {}

/**
 * @description The structured name (`N`): family, given, additional, honorific prefix and honorific suffix.
 */
export class VCardName
  extends /*@__PURE__*/ Schema.Opaque<VCardName, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      family: /*@__PURE__*/ Schema.optional(Schema.String),
      given: /*@__PURE__*/ Schema.optional(Schema.String),
      additional: /*@__PURE__*/ Schema.optional(Schema.String),
      prefix: /*@__PURE__*/ Schema.optional(Schema.String),
      suffix: /*@__PURE__*/ Schema.optional(Schema.String),
      /**
       * @description The `ENCODING` parameter when the value was quoted-printable and decoded, e.g. `QUOTED-PRINTABLE` (2.1/3.0 only).
       */
      encoding: /*@__PURE__*/ Schema.optional(Schema.String),
    })
  ) {}

/**
 * @description A structured postal address (`ADR`), plus the `TYPE` values and `PREF` rank that qualify it.
 */
export class VCardAddress
  extends /*@__PURE__*/ Schema.Opaque<VCardAddress, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      poBox: /*@__PURE__*/ Schema.optional(Schema.String),
      extended: /*@__PURE__*/ Schema.optional(Schema.String),
      street: /*@__PURE__*/ Schema.optional(Schema.String),
      locality: /*@__PURE__*/ Schema.optional(Schema.String),
      region: /*@__PURE__*/ Schema.optional(Schema.String),
      postalCode: /*@__PURE__*/ Schema.optional(Schema.String),
      country: /*@__PURE__*/ Schema.optional(Schema.String),
      /**
       * @description The `TYPE` parameter values, lowercased.
       */
      types: /*@__PURE__*/ Schema.Array(Schema.String),
      /**
       * @description The `PREF` parameter: 1-100, where 1 is the most preferred address.
       */
      pref: /*@__PURE__*/ Schema.optional(Pref),
      /**
       * @description The `ENCODING` parameter when the value was quoted-printable and decoded, e.g. `QUOTED-PRINTABLE` (2.1/3.0 only).
       */
      encoding: /*@__PURE__*/ Schema.optional(Schema.String),
    })
  ) {}

/**
 * @description One parameter of an extension property, in the order it was written, e.g. `TYPE=work` on `X-...;TYPE=work:...`.
 */
export class VCardParameter
  extends /*@__PURE__*/ Schema.Opaque<VCardParameter, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      /**
       * @description The parameter name, uppercased.
       */
      name: Schema.String,
      /**
       * @description The parameter values, unquoted and split on commas outside quotes.
       */
      values: /*@__PURE__*/ Schema.Array(Schema.String),
    })
  ) {}

/**
 * @description A property the version document does not model, such as an `X-*` property: preserved verbatim (order, duplicates and parameters) and
 * emitted again on encode. `value` is the raw property value as written; text escapes are not resolved.
 */
export class VCardExtension
  extends /*@__PURE__*/ Schema.Opaque<VCardExtension, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      /**
       * @description The property name, uppercased, e.g. `X-VAT-NUMBER`.
       */
      name: Schema.String,
      /**
       * @description The parameters, in the order written.
       */
      params: /*@__PURE__*/ Schema.Array(VCardParameter),
      /**
       * @description The raw property value.
       */
      value: Schema.String,
    })
  ) {}

/**
 * @description A vCard 2.1 document, the properties defined by the vCard 2.1 specification — plus `emails`, a documented deviation: real-world 2.1
 * cards routinely carry `EMAIL`, and importers need it typed rather than extension-shaped.
 */
export class VCard21
  extends /*@__PURE__*/ Schema.Opaque<VCard21, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      version: /*@__PURE__*/ Schema.Literal('2.1'),
      formattedName: Schema.String,
      name: /*@__PURE__*/ Schema.optional(VCardName),
      telephones: /*@__PURE__*/ Schema.Array(VCardEntry),
      emails: /*@__PURE__*/ Schema.Array(VCardEntry),
      addresses: /*@__PURE__*/ Schema.Array(VCardAddress),
      urls: /*@__PURE__*/ Schema.Array(VCardEntry),
      photos: /*@__PURE__*/ Schema.Array(VCardMedia),
      timezone: /*@__PURE__*/ Schema.optional(Schema.String),
      geo: /*@__PURE__*/ Schema.optional(Schema.String),
      logos: /*@__PURE__*/ Schema.Array(VCardMedia),
      sounds: /*@__PURE__*/ Schema.Array(VCardMedia),
      keys: /*@__PURE__*/ Schema.Array(VCardMedia),
      birthday: /*@__PURE__*/ Schema.optional(Schema.String),
      title: /*@__PURE__*/ Schema.optional(Schema.String),
      role: /*@__PURE__*/ Schema.optional(Schema.String),
      organization: /*@__PURE__*/ Schema.optional(Schema.String),
      department: /*@__PURE__*/ Schema.optional(Schema.String),
      note: /*@__PURE__*/ Schema.optional(Schema.String),
      rev: /*@__PURE__*/ Schema.optional(Schema.String),
      uid: /*@__PURE__*/ Schema.optional(Schema.String),
      labels: /*@__PURE__*/ Schema.Array(VCardEntry),
      mailer: /*@__PURE__*/ Schema.optional(Schema.String),
      mailerEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      agents: /*@__PURE__*/ Schema.Array(VCardEntry),
      // Encodings of the single-valued text properties above (`formattedNameEncoding`, `titleEncoding`, ...): the `ENCODING` parameter when that
      // property was quoted-printable and decoded. `organizationEncoding` covers the whole ORG line, department included.
      formattedNameEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      titleEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      roleEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      organizationEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      noteEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      extensions: /*@__PURE__*/ Schema.Array(VCardExtension),
    })
  ) {}

/**
 * @description A vCard 3.0 document (RFC 2426) — plus `languages`, a documented deviation: `LANG` is a 4.0 property, but 3.0 cards in the wild carry
 * it and importers need it typed rather than extension-shaped.
 */
export class VCard30
  extends /*@__PURE__*/ Schema.Opaque<VCard30, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      version: /*@__PURE__*/ Schema.Literal('3.0'),
      formattedName: Schema.String,
      name: /*@__PURE__*/ Schema.optional(VCardName),
      nicknames: /*@__PURE__*/ Schema.Array(VCardTextList),
      photos: /*@__PURE__*/ Schema.Array(VCardMedia),
      birthday: /*@__PURE__*/ Schema.optional(Schema.String),
      addresses: /*@__PURE__*/ Schema.Array(VCardAddress),
      labels: /*@__PURE__*/ Schema.Array(VCardEntry),
      telephones: /*@__PURE__*/ Schema.Array(VCardEntry),
      emails: /*@__PURE__*/ Schema.Array(VCardEntry),
      languages: /*@__PURE__*/ Schema.Array(VCardEntry),
      mailer: /*@__PURE__*/ Schema.optional(Schema.String),
      timezone: /*@__PURE__*/ Schema.optional(Schema.String),
      geo: /*@__PURE__*/ Schema.optional(Schema.String),
      title: /*@__PURE__*/ Schema.optional(Schema.String),
      role: /*@__PURE__*/ Schema.optional(Schema.String),
      logos: /*@__PURE__*/ Schema.Array(VCardMedia),
      agents: /*@__PURE__*/ Schema.Array(VCardEntry),
      organization: /*@__PURE__*/ Schema.optional(Schema.String),
      department: /*@__PURE__*/ Schema.optional(Schema.String),
      note: /*@__PURE__*/ Schema.optional(Schema.String),
      rev: /*@__PURE__*/ Schema.optional(Schema.String),
      sounds: /*@__PURE__*/ Schema.Array(VCardMedia),
      urls: /*@__PURE__*/ Schema.Array(VCardEntry),
      uid: /*@__PURE__*/ Schema.optional(Schema.String),
      keys: /*@__PURE__*/ Schema.Array(VCardMedia),
      classification: /*@__PURE__*/ Schema.optional(Schema.String),
      categories: /*@__PURE__*/ Schema.Array(VCardTextList),
      productId: /*@__PURE__*/ Schema.optional(Schema.String),
      sortString: /*@__PURE__*/ Schema.optional(Schema.String),
      cardName: /*@__PURE__*/ Schema.optional(Schema.String),
      profile: /*@__PURE__*/ Schema.optional(Schema.String),
      source: /*@__PURE__*/ Schema.optional(Schema.String),
      // Encodings of the single-valued text properties above: the `ENCODING` parameter when that property was quoted-printable and decoded.
      // `organizationEncoding` covers the whole ORG line, department included.
      formattedNameEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      titleEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      roleEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      organizationEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      noteEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      mailerEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      classificationEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      productIdEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      sortStringEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      cardNameEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      extensions: /*@__PURE__*/ Schema.Array(VCardExtension),
    })
  ) {}

/**
 * @description A vCard 4.0 document (RFC 6350).
 */
export class VCard40
  extends /*@__PURE__*/ Schema.Opaque<VCard40, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      version: /*@__PURE__*/ Schema.Literal('4.0'),
      formattedName: Schema.String,
      name: /*@__PURE__*/ Schema.optional(VCardName),
      nicknames: /*@__PURE__*/ Schema.Array(VCardTextList),
      photos: /*@__PURE__*/ Schema.Array(VCardMedia),
      birthday: /*@__PURE__*/ Schema.optional(Schema.String),
      anniversary: /*@__PURE__*/ Schema.optional(Schema.String),
      gender: /*@__PURE__*/ Schema.optional(Schema.String),
      addresses: /*@__PURE__*/ Schema.Array(VCardAddress),
      telephones: /*@__PURE__*/ Schema.Array(VCardEntry),
      emails: /*@__PURE__*/ Schema.Array(VCardEntry),
      impps: /*@__PURE__*/ Schema.Array(VCardEntry),
      languages: /*@__PURE__*/ Schema.Array(VCardEntry),
      timezone: /*@__PURE__*/ Schema.optional(Schema.String),
      geo: /*@__PURE__*/ Schema.optional(Schema.String),
      title: /*@__PURE__*/ Schema.optional(Schema.String),
      role: /*@__PURE__*/ Schema.optional(Schema.String),
      logos: /*@__PURE__*/ Schema.Array(VCardMedia),
      organization: /*@__PURE__*/ Schema.optional(Schema.String),
      department: /*@__PURE__*/ Schema.optional(Schema.String),
      members: /*@__PURE__*/ Schema.Array(VCardEntry),
      related: /*@__PURE__*/ Schema.Array(VCardEntry),
      categories: /*@__PURE__*/ Schema.Array(VCardTextList),
      note: /*@__PURE__*/ Schema.optional(Schema.String),
      productId: /*@__PURE__*/ Schema.optional(Schema.String),
      rev: /*@__PURE__*/ Schema.optional(Schema.String),
      sounds: /*@__PURE__*/ Schema.Array(VCardMedia),
      uid: /*@__PURE__*/ Schema.optional(Schema.String),
      clientPidMaps: /*@__PURE__*/ Schema.Array(Schema.String),
      urls: /*@__PURE__*/ Schema.Array(VCardEntry),
      keys: /*@__PURE__*/ Schema.Array(VCardMedia),
      fburl: /*@__PURE__*/ Schema.optional(Schema.String),
      caladruri: /*@__PURE__*/ Schema.optional(Schema.String),
      caluri: /*@__PURE__*/ Schema.optional(Schema.String),
      xmls: /*@__PURE__*/ Schema.Array(VCardEntry),
      source: /*@__PURE__*/ Schema.optional(Schema.String),
      kind: /*@__PURE__*/ Schema.optional(Schema.String),
      // Encodings of the single-valued text properties above: the `ENCODING` parameter when that property was quoted-printable and decoded.
      // `organizationEncoding` covers the whole ORG line, department included.
      formattedNameEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      titleEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      roleEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      organizationEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      noteEncoding: /*@__PURE__*/ Schema.optional(Schema.String),
      extensions: /*@__PURE__*/ Schema.Array(VCardExtension),
    })
  ) {}

/**
 * @description Any supported vCard document: 2.1, 3.0 or 4.0, told apart by its `version` literal.
 */
export const VCard = /*@__PURE__*/ Schema.Union([VCard21, VCard30, VCard40]);

/**
 * @description The decoded type of {@link VCard}.
 */
export type VCard = typeof VCard.Type;

/**
 * @description The encoded (plain data) type of {@link VCard}: the union of the three version structs.
 */
export type VCardEncoded = typeof VCard.Encoded;

/**
 * @description One problem found while importing a possibly multi-card file: a malformed card, stray content, or the absence of any card. `line` is
 * the 1-based line in the input where available; `cardIndex` is the 0-based index of the `BEGIN:VCARD` block the problem belongs to.
 */
export class VCardImportIssue
  extends /*@__PURE__*/ Schema.Opaque<VCardImportIssue, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({
      message: Schema.String,
      line: /*@__PURE__*/ Schema.optional(Schema.Int),
      cardIndex: /*@__PURE__*/ Schema.optional(Schema.Int),
    })
  ) {}

/**
 * @description The result of importing a file that may hold several cards: every card that decoded, plus one issue per card (or strayline) that did
 * not. A malformed card never fails the whole file.
 */
export class VCardImportResult
  extends /*@__PURE__*/ Schema.Opaque<VCardImportResult, { readonly brand: unique symbol }>()(
    /*@__PURE__*/ Schema.Struct({ cards: /*@__PURE__*/ Schema.Array(VCard), issues: /*@__PURE__*/ Schema.Array(VCardImportIssue) })
  ) {}
