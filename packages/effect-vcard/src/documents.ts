/**
 * @description Per-version document parsing and formatting, on top of the shared text layer.
 *
 * One draft collects every property a card may carry; each version then projects the draft onto the properties its specification defines. The version
 * decoders reject a card whose `VERSION` is not their own, so they compose into a union that decodes any supported format.
 */
import { Array, Option, Result, String } from 'effect';

import type { VCardEncoded } from './schema.ts';
import type { VCard21, VCard30, VCard40, VCardAddress, VCardEntry, VCardExtension, VCardMedia, VCardName, VCardTextList } from './schema.ts';
import type { ContentLine, UnfoldedLine } from './text.ts';

import {
  component,
  components,
  escapeText,
  formatParams,
  foldLines,
  paramValues,
  parseContentLine,
  prefOf,
  quoteParam,
  splitEscaped,
  typesOf,
  unescapeText,
  unfoldLines,
} from './text.ts';

type Entry = typeof VCardEntry.Encoded;
type Extension = typeof VCardExtension.Encoded;
type Media = typeof VCardMedia.Encoded;
type TextList = typeof VCardTextList.Encoded;
type Name = typeof VCardName.Encoded;
type Address = typeof VCardAddress.Encoded;
export type Card21 = typeof VCard21.Encoded;
export type Card30 = typeof VCard30.Encoded;
export type Card40 = typeof VCard40.Encoded;

const isSupportedVersion = (version: string): boolean => version === '2.1' || version === '3.0' || version === '4.0';

interface Draft {
  formattedName: string | undefined;
  name: Name | undefined;
  nicknames: Array<TextList>;
  photos: Array<Media>;
  birthday: string | undefined;
  anniversary: string | undefined;
  gender: string | undefined;
  addresses: Array<Address>;
  labels: Array<Entry>;
  telephones: Array<Entry>;
  emails: Array<Entry>;
  impps: Array<Entry>;
  languages: Array<Entry>;
  timezone: string | undefined;
  geo: string | undefined;
  title: string | undefined;
  role: string | undefined;
  logos: Array<Media>;
  organization: string | undefined;
  department: string | undefined;
  members: Array<Entry>;
  related: Array<Entry>;
  categories: Array<TextList>;
  note: string | undefined;
  productId: string | undefined;
  rev: string | undefined;
  sounds: Array<Media>;
  uid: string | undefined;
  clientPidMaps: Array<string>;
  urls: Array<Entry>;
  keys: Array<Media>;
  fburl: string | undefined;
  caladruri: string | undefined;
  caluri: string | undefined;
  xmls: Array<Entry>;
  source: string | undefined;
  kind: string | undefined;
  mailer: string | undefined;
  classification: string | undefined;
  sortString: string | undefined;
  cardName: string | undefined;
  profile: string | undefined;
  agents: Array<Entry>;
  extensions: Array<Extension>;
}

const makeDraft = (): Draft => ({
  formattedName: undefined,
  name: undefined,
  nicknames: [],
  photos: [],
  birthday: undefined,
  anniversary: undefined,
  gender: undefined,
  addresses: [],
  labels: [],
  telephones: [],
  emails: [],
  impps: [],
  languages: [],
  timezone: undefined,
  geo: undefined,
  title: undefined,
  role: undefined,
  logos: [],
  organization: undefined,
  department: undefined,
  members: [],
  related: [],
  categories: [],
  note: undefined,
  productId: undefined,
  rev: undefined,
  sounds: [],
  uid: undefined,
  clientPidMaps: [],
  urls: [],
  keys: [],
  fburl: undefined,
  caladruri: undefined,
  caluri: undefined,
  xmls: [],
  source: undefined,
  kind: undefined,
  mailer: undefined,
  classification: undefined,
  sortString: undefined,
  cardName: undefined,
  profile: undefined,
  agents: [],
  extensions: [],
});

const parseList = (value: string): Array<string> => Array.filter(Array.map(splitEscaped(value, ','), unescapeText), entry => entry !== '');

const entryOf = (line: ContentLine, value: string): Entry => ({ value, types: typesOf(line), pref: Option.getOrUndefined(prefOf(line)) });

const mediaOf = (line: ContentLine): Media => ({
  value: line.value,
  mediaType: paramValues(line, 'MEDIATYPE')[0],
  types: typesOf(line),
  pref: Option.getOrUndefined(prefOf(line)),
});

const textListOf = (line: ContentLine): TextList => ({
  values: parseList(line.value),
  types: typesOf(line),
  pref: Option.getOrUndefined(prefOf(line)),
});

const parseName = (value: string): Name => {
  const parts = components(value);
  return {
    family: Option.getOrUndefined(component(parts, 0)),
    given: Option.getOrUndefined(component(parts, 1)),
    additional: Option.getOrUndefined(component(parts, 2)),
    prefix: Option.getOrUndefined(component(parts, 3)),
    suffix: Option.getOrUndefined(component(parts, 4)),
  };
};

const parseAddress = (line: ContentLine): Address => {
  const parts = components(line.value);
  return {
    poBox: Option.getOrUndefined(component(parts, 0)),
    extended: Option.getOrUndefined(component(parts, 1)),
    street: Option.getOrUndefined(component(parts, 2)),
    locality: Option.getOrUndefined(component(parts, 3)),
    region: Option.getOrUndefined(component(parts, 4)),
    postalCode: Option.getOrUndefined(component(parts, 5)),
    country: Option.getOrUndefined(component(parts, 6)),
    types: typesOf(line),
    pref: Option.getOrUndefined(prefOf(line)),
  };
};

const addOrganization = (draft: Draft, value: string): void => {
  const parts = components(value);
  draft.organization ??= Option.getOrUndefined(component(parts, 0));
  draft.department ??= Option.getOrUndefined(component(parts, 1));
};

// One handler per supported property. A property a version's document does not model (see MODELED_PROPERTIES below) is not dispatched to a handler:
// it is kept, in order, as a VCardExtension instead.
const PROPERTY_HANDLERS: Readonly<Record<string, (draft: Draft, line: ContentLine) => void>> = {
  FN: (draft, line) => {
    draft.formattedName ??= unescapeText(line.value);
  },
  N: (draft, line) => {
    draft.name ??= parseName(line.value);
  },
  NICKNAME: (draft, line) => {
    draft.nicknames.push(textListOf(line));
  },
  PHOTO: (draft, line) => {
    draft.photos.push(mediaOf(line));
  },
  BDAY: (draft, line) => {
    draft.birthday ??= unescapeText(line.value);
  },
  ANNIVERSARY: (draft, line) => {
    draft.anniversary ??= unescapeText(line.value);
  },
  GENDER: (draft, line) => {
    draft.gender ??= unescapeText(line.value);
  },
  ADR: (draft, line) => {
    draft.addresses.push(parseAddress(line));
  },
  LABEL: (draft, line) => {
    draft.labels.push(entryOf(line, unescapeText(line.value)));
  },
  TEL: (draft, line) => {
    draft.telephones.push(entryOf(line, unescapeText(line.value)));
  },
  EMAIL: (draft, line) => {
    draft.emails.push(entryOf(line, unescapeText(line.value)));
  },
  IMPP: (draft, line) => {
    draft.impps.push(entryOf(line, line.value));
  },
  LANG: (draft, line) => {
    draft.languages.push(entryOf(line, line.value));
  },
  TZ: (draft, line) => {
    draft.timezone ??= line.value;
  },
  GEO: (draft, line) => {
    draft.geo ??= line.value;
  },
  TITLE: (draft, line) => {
    draft.title ??= unescapeText(line.value);
  },
  ROLE: (draft, line) => {
    draft.role ??= unescapeText(line.value);
  },
  LOGO: (draft, line) => {
    draft.logos.push(mediaOf(line));
  },
  ORG: (draft, line) => {
    addOrganization(draft, line.value);
  },
  MEMBER: (draft, line) => {
    draft.members.push(entryOf(line, line.value));
  },
  RELATED: (draft, line) => {
    draft.related.push(entryOf(line, line.value));
  },
  CATEGORIES: (draft, line) => {
    draft.categories.push(textListOf(line));
  },
  NOTE: (draft, line) => {
    draft.note ??= unescapeText(line.value);
  },
  PRODID: (draft, line) => {
    draft.productId ??= unescapeText(line.value);
  },
  REV: (draft, line) => {
    draft.rev ??= line.value;
  },
  SOUND: (draft, line) => {
    draft.sounds.push(mediaOf(line));
  },
  UID: (draft, line) => {
    draft.uid ??= line.value;
  },
  CLIENTPIDMAP: (draft, line) => {
    draft.clientPidMaps.push(line.value);
  },
  URL: (draft, line) => {
    draft.urls.push(entryOf(line, line.value));
  },
  KEY: (draft, line) => {
    draft.keys.push(mediaOf(line));
  },
  FBURL: (draft, line) => {
    draft.fburl ??= line.value;
  },
  CALADRURI: (draft, line) => {
    draft.caladruri ??= line.value;
  },
  CALURI: (draft, line) => {
    draft.caluri ??= line.value;
  },
  XML: (draft, line) => {
    draft.xmls.push(entryOf(line, line.value));
  },
  SOURCE: (draft, line) => {
    draft.source ??= line.value;
  },
  KIND: (draft, line) => {
    draft.kind ??= unescapeText(line.value);
  },
  MAILER: (draft, line) => {
    draft.mailer ??= unescapeText(line.value);
  },
  CLASS: (draft, line) => {
    draft.classification ??= unescapeText(line.value);
  },
  'SORT-STRING': (draft, line) => {
    draft.sortString ??= unescapeText(line.value);
  },
  NAME: (draft, line) => {
    draft.cardName ??= unescapeText(line.value);
  },
  PROFILE: (draft, line) => {
    draft.profile ??= line.value;
  },
  AGENT: (draft, line) => {
    draft.agents.push(entryOf(line, line.value));
  },
};

const extensionOf = (line: ContentLine): Extension => ({
  name: line.name,
  params: Array.map(line.parameters, parameter => ({ name: parameter.name, values: [...parameter.values] })),
  value: line.value,
});

// The properties each version document models. Anything else on a card of that version — X-* properties included — becomes an extension. EMAIL on
// 2.1 and LANG on 3.0 are deliberate deviations, added here when those fields land on their documents.
const COMMON_MODELED = [
  'FN',
  'N',
  'TEL',
  'ADR',
  'URL',
  'PHOTO',
  'TZ',
  'GEO',
  'LOGO',
  'SOUND',
  'KEY',
  'BDAY',
  'TITLE',
  'ROLE',
  'ORG',
  'NOTE',
  'REV',
  'UID',
];
const MODELED_PROPERTIES: Readonly<Record<string, ReadonlySet<string>>> = {
  '2.1': new Set([...COMMON_MODELED, 'LABEL', 'MAILER', 'AGENT']),
  '3.0': new Set([
    ...COMMON_MODELED,
    'LABEL',
    'MAILER',
    'AGENT',
    'NICKNAME',
    'EMAIL',
    'CLASS',
    'CATEGORIES',
    'PRODID',
    'SORT-STRING',
    'NAME',
    'PROFILE',
    'SOURCE',
  ]),
  '4.0': new Set([
    ...COMMON_MODELED,
    'NICKNAME',
    'ANNIVERSARY',
    'GENDER',
    'EMAIL',
    'IMPP',
    'LANG',
    'MEMBER',
    'RELATED',
    'CATEGORIES',
    'PRODID',
    'CLIENTPIDMAP',
    'FBURL',
    'CALADRURI',
    'CALURI',
    'XML',
    'SOURCE',
    'KIND',
  ]),
};

// The display name a card without FN implies from N, in the order a person reads it.
const composeName = (name: Option.Option<Name>): Option.Option<string> =>
  Option.flatMap(name, value => {
    const parts = Array.filterMap([value.prefix, value.given, value.additional, value.family, value.suffix], part =>
      part === undefined || part === '' ? Result.failVoid : Result.succeed(part)
    );
    const composed = String.trim(Array.join(parts, ' '));
    return composed === '' ? Option.none() : Option.some(composed);
  });

interface ParsedCard {
  readonly version: string;
  readonly draft: Draft;
  readonly formattedName: string;
}

interface CardState {
  readonly errors: Array<string>;
  readonly draft: Draft;
  readonly content: Array<ContentLine>;
  version: string | undefined;
  started: boolean;
  ended: boolean;
}

const makeCardState = (): CardState => ({ errors: [], draft: makeDraft(), content: [], version: undefined, started: false, ended: false });

const handleBoundary = (state: CardState, line: ContentLine, lineNumber: number): void => {
  if (String.toUpperCase(line.value) !== 'VCARD') {
    state.errors.push(`Line ${lineNumber}: unsupported ${line.name} type "${line.value}". Expected VCARD.`);
    return;
  }

  if (line.name === 'BEGIN') {
    if (state.started) state.errors.push(`Line ${lineNumber}: unexpected BEGIN:VCARD; only one vCard is supported per document.`);
    state.started = true;
    return;
  }

  if (!state.started) state.errors.push(`Line ${lineNumber}: END:VCARD without a matching BEGIN:VCARD.`);
  else if (state.ended) state.errors.push(`Line ${lineNumber}: duplicate END:VCARD.`);
  else state.ended = true;
};

const handleProperty = (state: CardState, line: ContentLine, lineNumber: number): void => {
  if (!state.started) {
    state.errors.push(`Line ${lineNumber}: property "${line.name}" appears before BEGIN:VCARD.`);
    return;
  }
  if (state.ended) {
    state.errors.push(`Line ${lineNumber}: property "${line.name}" appears after END:VCARD.`);
    return;
  }
  if (line.name === 'VERSION') {
    state.version ??= String.trim(line.value);
    return;
  }
  state.content.push(line);
};

// Dispatches the collected properties once VERSION is known: modeled properties go to their handler, the rest are kept as extensions in order. An
// unsupported or missing version models nothing precisely, so every handled property is dispatched and the card still fails validation below.
const dispatchContent = (state: CardState): void => {
  const modeled = state.version === undefined ? undefined : MODELED_PROPERTIES[state.version];
  for (const line of state.content) {
    const handler = PROPERTY_HANDLERS[line.name];
    if (handler !== undefined && (modeled === undefined || modeled.has(line.name))) handler(state.draft, line);
    else state.draft.extensions.push(extensionOf(line));
  }
};

const handleLine = (state: CardState, raw: string, lineNumber: number): void => {
  const parsed = parseContentLine(raw);
  if (Option.isNone(parsed)) {
    state.errors.push(`Line ${lineNumber}: expected "name:value", got "${raw}".`);
    return;
  }

  const line = parsed.value;
  if (line.name === 'BEGIN' || line.name === 'END') handleBoundary(state, line, lineNumber);
  else handleProperty(state, line, lineNumber);
};

const validateStructure = (state: CardState): void => {
  if (!state.started) state.errors.push('Missing BEGIN:VCARD.');
  if (!state.ended) state.errors.push('Missing END:VCARD.');
};

const validateVersion = (state: CardState): void => {
  if (state.version === undefined) state.errors.push('Missing VERSION property.');
  else if (!isSupportedVersion(state.version)) state.errors.push(`Unsupported vCard version "${state.version}". Expected 2.1, 3.0 or 4.0.`);
};

const finishCard = (state: CardState): Result.Result<ParsedCard, string> => {
  const { draft, errors, version } = state;
  validateStructure(state);
  validateVersion(state);
  dispatchContent(state);

  const formattedName = draft.formattedName ?? Option.fromUndefinedOr(draft.name).pipe(composeName, Option.getOrUndefined);
  if (formattedName === undefined) {
    errors.push('Missing FN property.');
    return Result.fail(Array.join(errors, ' '));
  }
  if (errors.length > 0 || version === undefined) return Result.fail(Array.join(errors, ' '));

  return Result.succeed({ version, draft, formattedName });
};

// Reads one card from unfolded lines carrying their original line numbers: structure (BEGIN/END, one card), VERSION, every property, and the
// display name.
const parseCardLines = (lines: ReadonlyArray<UnfoldedLine>): Result.Result<ParsedCard, string> => {
  const state = makeCardState();
  for (const line of lines) {
    if (!String.isEmpty(line.text)) handleLine(state, line.text, line.line);
  }
  return finishCard(state);
};

const parseCard = (input: string): Result.Result<ParsedCard, string> => parseCardLines(unfoldLines(input));

const commonFields = (draft: Draft, formattedName: string) => ({
  formattedName,
  name: draft.name,
  organization: draft.organization,
  department: draft.department,
  title: draft.title,
  role: draft.role,
  note: draft.note,
  rev: draft.rev,
  uid: draft.uid,
  birthday: draft.birthday,
  telephones: draft.telephones,
  addresses: draft.addresses,
  urls: draft.urls,
  photos: draft.photos,
  timezone: draft.timezone,
  geo: draft.geo,
  logos: draft.logos,
  sounds: draft.sounds,
  keys: draft.keys,
  extensions: draft.extensions,
});

const toVCard21 = (draft: Draft, formattedName: string): Card21 => ({
  version: '2.1',
  ...commonFields(draft, formattedName),
  labels: draft.labels,
  mailer: draft.mailer,
  agents: draft.agents,
});

const toVCard30 = (draft: Draft, formattedName: string): Card30 => ({
  version: '3.0',
  ...commonFields(draft, formattedName),
  nicknames: draft.nicknames,
  emails: draft.emails,
  labels: draft.labels,
  mailer: draft.mailer,
  agents: draft.agents,
  classification: draft.classification,
  categories: draft.categories,
  productId: draft.productId,
  sortString: draft.sortString,
  cardName: draft.cardName,
  profile: draft.profile,
  source: draft.source,
});

const toVCard40 = (draft: Draft, formattedName: string): Card40 => ({
  version: '4.0',
  ...commonFields(draft, formattedName),
  nicknames: draft.nicknames,
  anniversary: draft.anniversary,
  gender: draft.gender,
  emails: draft.emails,
  impps: draft.impps,
  languages: draft.languages,
  members: draft.members,
  related: draft.related,
  categories: draft.categories,
  productId: draft.productId,
  clientPidMaps: draft.clientPidMaps,
  fburl: draft.fburl,
  caladruri: draft.caladruri,
  caluri: draft.caluri,
  xmls: draft.xmls,
  source: draft.source,
  kind: draft.kind,
});

const parseAs = <A>(input: string, version: string, project: (draft: Draft, formattedName: string) => A): Result.Result<A, string> => {
  const parsed = parseCard(input);
  if (Result.isFailure(parsed)) return Result.fail(parsed.failure);
  if (parsed.success.version !== version) return Result.fail(`Expected vCard ${version}, got ${parsed.success.version}.`);
  return Result.succeed(project(parsed.success.draft, parsed.success.formattedName));
};

/**
 * @description Parses vCard 2.1 content, rejecting a card that declares another version.
 */
export const parseVCard21 = (input: string): Result.Result<Card21, string> => parseAs(input, '2.1', toVCard21);

/**
 * @description Parses vCard 3.0 content, rejecting a card that declares another version.
 */
export const parseVCard30 = (input: string): Result.Result<Card30, string> => parseAs(input, '3.0', toVCard30);

/**
 * @description Parses vCard 4.0 content, rejecting a card that declares another version.
 */
export const parseVCard40 = (input: string): Result.Result<Card40, string> => parseAs(input, '4.0', toVCard40);

/**
 * @description Parses any supported vCard into the document type matching its `VERSION`.
 */
export const parseVCard = (input: string): Result.Result<Card21 | Card30 | Card40, string> => {
  const parsed = parseCard(input);
  if (Result.isFailure(parsed)) return Result.fail(parsed.failure);

  const { draft, formattedName, version } = parsed.success;
  if (version === '2.1') return Result.succeed(toVCard21(draft, formattedName));
  if (version === '3.0') return Result.succeed(toVCard30(draft, formattedName));
  return Result.succeed(toVCard40(draft, formattedName));
};

interface Parameterized {
  readonly types: ReadonlyArray<string>;
  readonly pref?: number | undefined;
}

interface EntryLike extends Parameterized {
  readonly value: string;
}

interface MediaLike extends EntryLike {
  readonly mediaType?: string | undefined;
}

const paramsOf = (entry: Parameterized): string => formatParams(entry.types, Option.fromUndefinedOr(entry.pref));

const textLine = (name: string, value: Option.Option<string>): Array<string> =>
  Option.match(value, { onNone: () => [], onSome: text => [`${name}:${escapeText(text)}`] });

const rawLine = (name: string, value: Option.Option<string>): Array<string> =>
  Option.match(value, { onNone: () => [], onSome: text => [`${name}:${text}`] });

const textEntries = (name: string, entries: ReadonlyArray<EntryLike>, extra = ''): Array<string> =>
  Array.map(entries, entry => `${name}${extra}${paramsOf(entry)}:${escapeText(entry.value)}`);

const rawEntries = (name: string, entries: ReadonlyArray<EntryLike>): Array<string> =>
  Array.map(entries, entry => `${name}${paramsOf(entry)}:${entry.value}`);

const mediaLines = (name: string, entries: ReadonlyArray<MediaLike>): Array<string> =>
  Array.map(
    entries,
    entry => `${name}${entry.mediaType === undefined ? '' : `;MEDIATYPE=${quoteParam(entry.mediaType)}`}${paramsOf(entry)}:${entry.value}`
  );

const textListLines = (name: string, lists: ReadonlyArray<typeof VCardTextList.Encoded>): Array<string> =>
  Array.map(lists, list => `${name}${paramsOf(list)}:${Array.join(Array.map(list.values, escapeText), ',')}`);

const nameLine = (name: Option.Option<typeof VCardName.Encoded>): Array<string> =>
  Option.match(name, {
    onNone: () => [],
    onSome: value => [
      `N:${Array.join(
        Array.map([value.family, value.given, value.additional, value.prefix, value.suffix], part => (part === undefined ? '' : escapeText(part))),
        ';'
      )}`,
    ],
  });

const extensionLines = (extensions: ReadonlyArray<Extension>): Array<string> =>
  Array.map(
    extensions,
    extension =>
      `${extension.name}${Array.join(
        Array.map(extension.params, parameter => `;${parameter.name}=${Array.join(Array.map(parameter.values, quoteParam), ',')}`),
        ''
      )}:${extension.value}`
  );

const addressLines = (addresses: ReadonlyArray<typeof VCardAddress.Encoded>): Array<string> =>
  Array.map(
    addresses,
    address =>
      `ADR${paramsOf(address)}:${Array.join(
        Array.map([address.poBox, address.extended, address.street, address.locality, address.region, address.postalCode, address.country], part =>
          part === undefined ? '' : escapeText(part)
        ),
        ';'
      )}`
  );

const commonLines = (card: VCardEncoded, telExtra: string): Array<string> => [
  `FN:${escapeText(card.formattedName)}`,
  ...nameLine(Option.fromUndefinedOr(card.name)),
  ...(card.organization === undefined && card.department === undefined
    ? []
    : [`ORG:${escapeText(card.organization ?? '')}${card.department === undefined ? '' : `;${escapeText(card.department)}`}`]),
  ...textLine('TITLE', Option.fromUndefinedOr(card.title)),
  ...textLine('ROLE', Option.fromUndefinedOr(card.role)),
  ...textEntries('TEL', card.telephones, telExtra),
  ...addressLines(card.addresses),
  ...rawEntries('URL', card.urls),
  ...mediaLines('PHOTO', card.photos),
  ...mediaLines('LOGO', card.logos),
  ...mediaLines('SOUND', card.sounds),
  ...mediaLines('KEY', card.keys),
  ...rawLine('BDAY', Option.fromUndefinedOr(card.birthday)),
  ...rawLine('TZ', Option.fromUndefinedOr(card.timezone)),
  ...rawLine('GEO', Option.fromUndefinedOr(card.geo)),
  ...textLine('NOTE', Option.fromUndefinedOr(card.note)),
  ...rawLine('REV', Option.fromUndefinedOr(card.rev)),
  ...rawLine('UID', Option.fromUndefinedOr(card.uid)),
];

/**
 * @description Formats a vCard 2.1 document as vCard 2.1 text.
 */
export const formatVCard21 = (card: typeof VCard21.Encoded): string =>
  foldLines([
    'BEGIN:VCARD',
    'VERSION:2.1',
    ...commonLines(card, ''),
    ...textEntries('LABEL', card.labels),
    ...textLine('MAILER', Option.fromUndefinedOr(card.mailer)),
    ...rawEntries('AGENT', card.agents),
    ...extensionLines(card.extensions),
    'END:VCARD',
  ]);

/**
 * @description Formats a vCard 3.0 document as vCard 3.0 text.
 */
export const formatVCard30 = (card: typeof VCard30.Encoded): string =>
  foldLines([
    'BEGIN:VCARD',
    'VERSION:3.0',
    ...commonLines(card, ''),
    ...textListLines('NICKNAME', card.nicknames),
    ...textEntries('EMAIL', card.emails),
    ...textEntries('LABEL', card.labels),
    ...textLine('MAILER', Option.fromUndefinedOr(card.mailer)),
    ...rawEntries('AGENT', card.agents),
    ...textLine('CLASS', Option.fromUndefinedOr(card.classification)),
    ...textListLines('CATEGORIES', card.categories),
    ...textLine('PRODID', Option.fromUndefinedOr(card.productId)),
    ...textLine('SORT-STRING', Option.fromUndefinedOr(card.sortString)),
    ...textLine('NAME', Option.fromUndefinedOr(card.cardName)),
    ...rawLine('PROFILE', Option.fromUndefinedOr(card.profile)),
    ...rawLine('SOURCE', Option.fromUndefinedOr(card.source)),
    ...extensionLines(card.extensions),
    'END:VCARD',
  ]);

/**
 * @description Formats a vCard 4.0 document as vCard 4.0 text.
 */
export const formatVCard40 = (card: typeof VCard40.Encoded): string =>
  foldLines([
    'BEGIN:VCARD',
    'VERSION:4.0',
    ...commonLines(card, ';VALUE=text'),
    ...textListLines('NICKNAME', card.nicknames),
    ...rawLine('ANNIVERSARY', Option.fromUndefinedOr(card.anniversary)),
    ...rawLine('GENDER', Option.fromUndefinedOr(card.gender)),
    ...textEntries('EMAIL', card.emails),
    ...rawEntries('IMPP', card.impps),
    ...rawEntries('LANG', card.languages),
    ...rawEntries('MEMBER', card.members),
    ...rawEntries('RELATED', card.related),
    ...textListLines('CATEGORIES', card.categories),
    ...rawLine('PRODID', Option.fromUndefinedOr(card.productId)),
    ...Array.map(card.clientPidMaps, map => `CLIENTPIDMAP:${map}`),
    ...rawLine('FBURL', Option.fromUndefinedOr(card.fburl)),
    ...rawLine('CALADRURI', Option.fromUndefinedOr(card.caladruri)),
    ...rawLine('CALURI', Option.fromUndefinedOr(card.caluri)),
    ...rawEntries('XML', card.xmls),
    ...rawLine('SOURCE', Option.fromUndefinedOr(card.source)),
    ...textLine('KIND', Option.fromUndefinedOr(card.kind)),
    ...extensionLines(card.extensions),
    'END:VCARD',
  ]);

/**
 * @description Formats any supported document back to text in its own version.
 */
export const formatVCard = (card: VCardEncoded): string => {
  if (card.version === '2.1') return formatVCard21(card);
  if (card.version === '3.0') return formatVCard30(card);
  return formatVCard40(card);
};
