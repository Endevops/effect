/**
 * @description The contact model a vCard decodes into.
 *
 * Every property keeps the vCard parameters that qualify it (`TYPE`, `PREF`) so a decode followed by an encode does not silently drop them.
 * Properties that can appear more than once are arrays; everything else is optional.
 */
import { Schema } from 'effect';

/**
 * @description One value of a multi-valued contact property (email, phone, URL, IMPP), with its vCard `TYPE` values and optional `PREF` rank.
 */
export class ContactEntry extends Schema.Class<ContactEntry, { readonly brand: unique symbol }>('ContactEntry')({
  /**
   * @description The property value, with vCard text escapes resolved.
   */
  value: Schema.String,
  /**
   * @description The `TYPE` parameter values, lowercased, e.g. `["work", "voice"]`.
   */
  types: Schema.Array(Schema.String),
  /**
   * @description The `PREF` parameter: 1 is the most preferred value.
   */
  pref: Schema.optional(Schema.Int),
}) {}

/**
 * @description A photo attached to a contact. `value` is whatever the card carried: a URI, a `data:` URI, or raw base64 for legacy cards.
 */
export class ContactPhoto extends Schema.Class<ContactPhoto, { readonly brand: unique symbol }>('ContactPhoto')({
  /**
   * @description The photo URI, `data:` URI or legacy base64 payload.
   */
  value: Schema.String,
  /**
   * @description The `MEDIATYPE` parameter (vCard 4.0), e.g. `image/jpeg`.
   */
  mediaType: Schema.optional(Schema.String),
  /**
   * @description The `TYPE` parameter values, lowercased. Legacy cards put the image format here, e.g. `["jpeg"]`.
   */
  types: Schema.Array(Schema.String),
  /**
   * @description The `PREF` parameter: 1 is the most preferred photo.
   */
  pref: Schema.optional(Schema.Int),
}) {}

/**
 * @description The structured name (`N` property): family, given, additional, honorific prefix and honorific suffix.
 */
export class ContactName extends Schema.Class<ContactName, { readonly brand: unique symbol }>('ContactName')({
  family: Schema.optional(Schema.String),
  given: Schema.optional(Schema.String),
  additional: Schema.optional(Schema.String),
  prefix: Schema.optional(Schema.String),
  suffix: Schema.optional(Schema.String),
}) {}

/**
 * @description A structured postal address (`ADR` property), plus the `TYPE` values and `PREF` rank that qualify it.
 */
export class ContactAddress extends Schema.Class<ContactAddress, { readonly brand: unique symbol }>('ContactAddress')({
  poBox: Schema.optional(Schema.String),
  extended: Schema.optional(Schema.String),
  street: Schema.optional(Schema.String),
  locality: Schema.optional(Schema.String),
  region: Schema.optional(Schema.String),
  postalCode: Schema.optional(Schema.String),
  country: Schema.optional(Schema.String),
  /**
   * @description The `TYPE` parameter values, lowercased, e.g. `["home"]`.
   */
  types: Schema.Array(Schema.String),
  /**
   * @description The `PREF` parameter: 1 is the most preferred address.
   */
  pref: Schema.optional(Schema.Int),
}) {}

/**
 * @description A contact decoded from vCard content.
 *
 * `formattedName` is the display name (`FN`). When a card has no `FN` but has an `N`, the name is composed from its components on decode. Encoding
 * always writes vCard 4.0, and writes `FN`, so the result is a valid 4.0 card.
 */
export class Contact extends Schema.Class<Contact, { readonly brand: unique symbol }>('Contact')({
  /**
   * @description The display name (`FN`).
   */
  formattedName: Schema.String,
  /**
   * @description The structured name (`N`).
   */
  name: Schema.optional(ContactName),
  /**
   * @description Every nickname (`NICKNAME`).
   */
  nicknames: Schema.Array(Schema.String),
  /**
   * @description The organization name, the first `ORG` component.
   */
  organization: Schema.optional(Schema.String),
  /**
   * @description The organizational unit, the second `ORG` component.
   */
  department: Schema.optional(Schema.String),
  /**
   * @description The job title (`TITLE`).
   */
  title: Schema.optional(Schema.String),
  /**
   * @description The role (`ROLE`).
   */
  role: Schema.optional(Schema.String),
  /**
   * @description Every email address (`EMAIL`).
   */
  emails: Schema.Array(ContactEntry),
  /**
   * @description Every phone number (`TEL`). A `tel:` URI scheme is stripped on decode.
   */
  phones: Schema.Array(ContactEntry),
  /**
   * @description Every postal address (`ADR`).
   */
  addresses: Schema.Array(ContactAddress),
  /**
   * @description Every website (`URL`).
   */
  urls: Schema.Array(ContactEntry),
  /**
   * @description Every instant-messaging address (`IMPP`).
   */
  impps: Schema.Array(ContactEntry),
  /**
   * @description Every photo (`PHOTO`).
   */
  photos: Schema.Array(ContactPhoto),
  /**
   * @description The unique identifier (`UID`).
   */
  uid: Schema.optional(Schema.String),
  /**
   * @description The revision timestamp (`REV`).
   */
  rev: Schema.optional(Schema.String),
  /**
   * @description The birthday (`BDAY`), kept as written.
   */
  birthday: Schema.optional(Schema.String),
  /**
   * @description The free-form note (`NOTE`).
   */
  note: Schema.optional(Schema.String),
}) {}
