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
const Pref = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }));

/**
 * @description A property value that can repeat (email, phone, URL, IMPP, ...), with its vCard `TYPE` values and optional `PREF` rank.
 */
export class VCardEntry extends Schema.Opaque<VCardEntry, { readonly brand: unique symbol }>()(
  Schema.Struct({
    /**
     * @description The value, with vCard text escapes resolved.
     */
    value: Schema.String,
    /**
     * @description The `TYPE` parameter values, lowercased, e.g. `["work", "voice"]`.
     */
    types: Schema.Array(Schema.String),
    /**
     * @description The `PREF` parameter: 1-100, where 1 is the most preferred value.
     */
    pref: Schema.optional(Pref),
    /**
     * @description The `ENCODING` parameter when the value was quoted-printable and decoded, e.g. `QUOTED-PRINTABLE` (2.1/3.0 only).
     */
    encoding: Schema.optional(Schema.String),
  })
) {}

/**
 * @description A media property (`PHOTO`, `LOGO`, `SOUND`, `KEY`): a URI, a `data:` URI or a legacy inline payload.
 */
export class VCardMedia extends Schema.Opaque<VCardMedia, { readonly brand: unique symbol }>()(
  Schema.Struct({
    /**
     * @description The URI, `data:` URI or legacy inline payload.
     */
    value: Schema.String,
    /**
     * @description The `MEDIATYPE` parameter (vCard 4.0), e.g. `image/jpeg`.
     */
    mediaType: Schema.optional(Schema.String),
    /**
     * @description The `TYPE` parameter values, lowercased. Legacy cards put the media format here, e.g. `["jpeg"]`.
     */
    types: Schema.Array(Schema.String),
    /**
     * @description The `PREF` parameter: 1-100, where 1 is the most preferred value.
     */
    pref: Schema.optional(Pref),
    /**
     * @description The `ENCODING` parameter when the value was quoted-printable and decoded, e.g. `QUOTED-PRINTABLE` (2.1/3.0 only).
     */
    encoding: Schema.optional(Schema.String),
  })
) {}

/**
 * @description A list-valued property (`NICKNAME`, `CATEGORIES`): the comma-separated values of one occurrence, with its parameters.
 */
export class VCardTextList extends Schema.Opaque<VCardTextList, { readonly brand: unique symbol }>()(
  Schema.Struct({
    /**
     * @description The individual list items, unescaped.
     */
    values: Schema.Array(Schema.String),
    /**
     * @description The `TYPE` parameter values, lowercased.
     */
    types: Schema.Array(Schema.String),
    /**
     * @description The `PREF` parameter: 1-100, where 1 is the most preferred value.
     */
    pref: Schema.optional(Pref),
    /**
     * @description The `ENCODING` parameter when the value was quoted-printable and decoded, e.g. `QUOTED-PRINTABLE` (2.1/3.0 only).
     */
    encoding: Schema.optional(Schema.String),
  })
) {}

/**
 * @description The structured name (`N`): family, given, additional, honorific prefix and honorific suffix.
 */
export class VCardName extends Schema.Opaque<VCardName, { readonly brand: unique symbol }>()(
  Schema.Struct({
    family: Schema.optional(Schema.String),
    given: Schema.optional(Schema.String),
    additional: Schema.optional(Schema.String),
    prefix: Schema.optional(Schema.String),
    suffix: Schema.optional(Schema.String),
    /**
     * @description The `ENCODING` parameter when the value was quoted-printable and decoded, e.g. `QUOTED-PRINTABLE` (2.1/3.0 only).
     */
    encoding: Schema.optional(Schema.String),
  })
) {}

/**
 * @description A structured postal address (`ADR`), plus the `TYPE` values and `PREF` rank that qualify it.
 */
export class VCardAddress extends Schema.Opaque<VCardAddress, { readonly brand: unique symbol }>()(
  Schema.Struct({
    poBox: Schema.optional(Schema.String),
    extended: Schema.optional(Schema.String),
    street: Schema.optional(Schema.String),
    locality: Schema.optional(Schema.String),
    region: Schema.optional(Schema.String),
    postalCode: Schema.optional(Schema.String),
    country: Schema.optional(Schema.String),
    /**
     * @description The `TYPE` parameter values, lowercased.
     */
    types: Schema.Array(Schema.String),
    /**
     * @description The `PREF` parameter: 1-100, where 1 is the most preferred address.
     */
    pref: Schema.optional(Pref),
    /**
     * @description The `ENCODING` parameter when the value was quoted-printable and decoded, e.g. `QUOTED-PRINTABLE` (2.1/3.0 only).
     */
    encoding: Schema.optional(Schema.String),
  })
) {}

/**
 * @description One parameter of an extension property, in the order it was written, e.g. `TYPE=work` on `X-...;TYPE=work:...`.
 */
export class VCardParameter extends Schema.Opaque<VCardParameter, { readonly brand: unique symbol }>()(
  Schema.Struct({
    /**
     * @description The parameter name, uppercased.
     */
    name: Schema.String,
    /**
     * @description The parameter values, unquoted and split on commas outside quotes.
     */
    values: Schema.Array(Schema.String),
  })
) {}

/**
 * @description A property the version document does not model, such as an `X-*` property: preserved verbatim (order, duplicates and parameters) and
 * emitted again on encode. `value` is the raw property value as written; text escapes are not resolved.
 */
export class VCardExtension extends Schema.Opaque<VCardExtension, { readonly brand: unique symbol }>()(
  Schema.Struct({
    /**
     * @description The property name, uppercased, e.g. `X-VAT-NUMBER`.
     */
    name: Schema.String,
    /**
     * @description The parameters, in the order written.
     */
    params: Schema.Array(VCardParameter),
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
export class VCard21 extends Schema.Opaque<VCard21, { readonly brand: unique symbol }>()(
  Schema.Struct({
    version: Schema.Literal('2.1'),
    formattedName: Schema.String,
    name: Schema.optional(VCardName),
    telephones: Schema.Array(VCardEntry),
    emails: Schema.Array(VCardEntry),
    addresses: Schema.Array(VCardAddress),
    urls: Schema.Array(VCardEntry),
    photos: Schema.Array(VCardMedia),
    timezone: Schema.optional(Schema.String),
    geo: Schema.optional(Schema.String),
    logos: Schema.Array(VCardMedia),
    sounds: Schema.Array(VCardMedia),
    keys: Schema.Array(VCardMedia),
    birthday: Schema.optional(Schema.String),
    title: Schema.optional(Schema.String),
    role: Schema.optional(Schema.String),
    organization: Schema.optional(Schema.String),
    department: Schema.optional(Schema.String),
    note: Schema.optional(Schema.String),
    rev: Schema.optional(Schema.String),
    uid: Schema.optional(Schema.String),
    labels: Schema.Array(VCardEntry),
    mailer: Schema.optional(Schema.String),
    mailerEncoding: Schema.optional(Schema.String),
    agents: Schema.Array(VCardEntry),
    // Encodings of the single-valued text properties above (`formattedNameEncoding`, `titleEncoding`, ...): the `ENCODING` parameter when that
    // property was quoted-printable and decoded. `organizationEncoding` covers the whole ORG line, department included.
    formattedNameEncoding: Schema.optional(Schema.String),
    titleEncoding: Schema.optional(Schema.String),
    roleEncoding: Schema.optional(Schema.String),
    organizationEncoding: Schema.optional(Schema.String),
    noteEncoding: Schema.optional(Schema.String),
    extensions: Schema.Array(VCardExtension),
  })
) {}

/**
 * @description A vCard 3.0 document (RFC 2426) — plus `languages`, a documented deviation: `LANG` is a 4.0 property, but 3.0 cards in the wild carry
 * it and importers need it typed rather than extension-shaped.
 */
export class VCard30 extends Schema.Opaque<VCard30, { readonly brand: unique symbol }>()(
  Schema.Struct({
    version: Schema.Literal('3.0'),
    formattedName: Schema.String,
    name: Schema.optional(VCardName),
    nicknames: Schema.Array(VCardTextList),
    photos: Schema.Array(VCardMedia),
    birthday: Schema.optional(Schema.String),
    addresses: Schema.Array(VCardAddress),
    labels: Schema.Array(VCardEntry),
    telephones: Schema.Array(VCardEntry),
    emails: Schema.Array(VCardEntry),
    languages: Schema.Array(VCardEntry),
    mailer: Schema.optional(Schema.String),
    timezone: Schema.optional(Schema.String),
    geo: Schema.optional(Schema.String),
    title: Schema.optional(Schema.String),
    role: Schema.optional(Schema.String),
    logos: Schema.Array(VCardMedia),
    agents: Schema.Array(VCardEntry),
    organization: Schema.optional(Schema.String),
    department: Schema.optional(Schema.String),
    note: Schema.optional(Schema.String),
    rev: Schema.optional(Schema.String),
    sounds: Schema.Array(VCardMedia),
    urls: Schema.Array(VCardEntry),
    uid: Schema.optional(Schema.String),
    keys: Schema.Array(VCardMedia),
    classification: Schema.optional(Schema.String),
    categories: Schema.Array(VCardTextList),
    productId: Schema.optional(Schema.String),
    sortString: Schema.optional(Schema.String),
    cardName: Schema.optional(Schema.String),
    profile: Schema.optional(Schema.String),
    source: Schema.optional(Schema.String),
    // Encodings of the single-valued text properties above: the `ENCODING` parameter when that property was quoted-printable and decoded.
    // `organizationEncoding` covers the whole ORG line, department included.
    formattedNameEncoding: Schema.optional(Schema.String),
    titleEncoding: Schema.optional(Schema.String),
    roleEncoding: Schema.optional(Schema.String),
    organizationEncoding: Schema.optional(Schema.String),
    noteEncoding: Schema.optional(Schema.String),
    mailerEncoding: Schema.optional(Schema.String),
    classificationEncoding: Schema.optional(Schema.String),
    productIdEncoding: Schema.optional(Schema.String),
    sortStringEncoding: Schema.optional(Schema.String),
    cardNameEncoding: Schema.optional(Schema.String),
    extensions: Schema.Array(VCardExtension),
  })
) {}

/**
 * @description A vCard 4.0 document (RFC 6350).
 */
export class VCard40 extends Schema.Opaque<VCard40, { readonly brand: unique symbol }>()(
  Schema.Struct({
    version: Schema.Literal('4.0'),
    formattedName: Schema.String,
    name: Schema.optional(VCardName),
    nicknames: Schema.Array(VCardTextList),
    photos: Schema.Array(VCardMedia),
    birthday: Schema.optional(Schema.String),
    anniversary: Schema.optional(Schema.String),
    gender: Schema.optional(Schema.String),
    addresses: Schema.Array(VCardAddress),
    telephones: Schema.Array(VCardEntry),
    emails: Schema.Array(VCardEntry),
    impps: Schema.Array(VCardEntry),
    languages: Schema.Array(VCardEntry),
    timezone: Schema.optional(Schema.String),
    geo: Schema.optional(Schema.String),
    title: Schema.optional(Schema.String),
    role: Schema.optional(Schema.String),
    logos: Schema.Array(VCardMedia),
    organization: Schema.optional(Schema.String),
    department: Schema.optional(Schema.String),
    members: Schema.Array(VCardEntry),
    related: Schema.Array(VCardEntry),
    categories: Schema.Array(VCardTextList),
    note: Schema.optional(Schema.String),
    productId: Schema.optional(Schema.String),
    rev: Schema.optional(Schema.String),
    sounds: Schema.Array(VCardMedia),
    uid: Schema.optional(Schema.String),
    clientPidMaps: Schema.Array(Schema.String),
    urls: Schema.Array(VCardEntry),
    keys: Schema.Array(VCardMedia),
    fburl: Schema.optional(Schema.String),
    caladruri: Schema.optional(Schema.String),
    caluri: Schema.optional(Schema.String),
    xmls: Schema.Array(VCardEntry),
    source: Schema.optional(Schema.String),
    kind: Schema.optional(Schema.String),
    // Encodings of the single-valued text properties above: the `ENCODING` parameter when that property was quoted-printable and decoded.
    // `organizationEncoding` covers the whole ORG line, department included.
    formattedNameEncoding: Schema.optional(Schema.String),
    titleEncoding: Schema.optional(Schema.String),
    roleEncoding: Schema.optional(Schema.String),
    organizationEncoding: Schema.optional(Schema.String),
    noteEncoding: Schema.optional(Schema.String),
    extensions: Schema.Array(VCardExtension),
  })
) {}

/**
 * @description Any supported vCard document: 2.1, 3.0 or 4.0, told apart by its `version` literal.
 */
export const VCard = Schema.Union([VCard21, VCard30, VCard40]);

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
export class VCardImportIssue extends Schema.Opaque<VCardImportIssue, { readonly brand: unique symbol }>()(
  Schema.Struct({ message: Schema.String, line: Schema.optional(Schema.Int), cardIndex: Schema.optional(Schema.Int) })
) {}

/**
 * @description The result of importing a file that may hold several cards: every card that decoded, plus one issue per card (or strayline) that did
 * not. A malformed card never fails the whole file.
 */
export class VCardImportResult extends Schema.Opaque<VCardImportResult, { readonly brand: unique symbol }>()(
  Schema.Struct({ cards: Schema.Array(VCard), issues: Schema.Array(VCardImportIssue) })
) {}
