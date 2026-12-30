/**
 * @description Per-version document parsing and formatting, on top of the shared text layer.
 *
 * One draft collects every property a card may carry; each version then projects the draft onto the properties its specification defines. The version
 * decoders reject a card whose `VERSION` is not their own, so they compose into a union that decodes any supported format.
 */

import * as Array from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Result from 'effect/Result';
import * as String from 'effect/String';

import type { VCardEncoded } from './schema.ts';
import type {
  VCard21,
  VCard30,
  VCard40,
  VCardAddress,
  VCardEntry,
  VCardExtension,
  VCardImportIssue,
  VCardMedia,
  VCardName,
  VCardTextList,
} from './schema.ts';
import type { ContentLine, UnfoldedLine } from './text.ts';

import {
  component,
  components,
  decodeQuotedPrintable,
  encodeQuotedPrintable,
  escapeText,
  formatParams,
  foldLines,
  paramValues,
  parseContentLine,
  prefOf,
  quoteParam,
  quotedPrintableEncodingOf,
  splitEscaped,
  typesOf,
  unescapeText,
  unfoldLines,
} from './text.ts';

type Entry = typeof VCardEntry.Encoded;
type Extension = typeof VCardExtension.Encoded;
type Issue = typeof VCardImportIssue.Encoded;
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
  formattedNameEncoding: string | undefined;
  titleEncoding: string | undefined;
  roleEncoding: string | undefined;
  organizationEncoding: string | undefined;
  noteEncoding: string | undefined;
  mailerEncoding: string | undefined;
  classificationEncoding: string | undefined;
  productIdEncoding: string | undefined;
  sortStringEncoding: string | undefined;
  cardNameEncoding: string | undefined;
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
  formattedNameEncoding: undefined,
  titleEncoding: undefined,
  roleEncoding: undefined,
  organizationEncoding: undefined,
  noteEncoding: undefined,
  mailerEncoding: undefined,
  classificationEncoding: undefined,
  productIdEncoding: undefined,
  sortStringEncoding: undefined,
  cardNameEncoding: undefined,
});

const parseList = (value: string): Array<string> => Array.filter(Array.map(splitEscaped(value, ','), unescapeText), entry => entry !== '');

// The `PREF` rank of a line: an explicit PREF parameter wins; otherwise a legacy `TYPE=PREF` means rank 1 (types are left unchanged).
const prefValueOf = (line: ContentLine): Option.Option<number> => {
  const explicit = prefOf(line);
  if (Option.isSome(explicit)) return explicit;
  return Array.some(typesOf(line), type => type === 'pref') ? Option.some(1) : Option.none();
};

const entryOf = (line: ContentLine, value: string): Entry => ({
  value,
  types: typesOf(line),
  pref: Option.getOrUndefined(prefValueOf(line)),
  encoding: line.encoding,
});

const mediaOf = (line: ContentLine): Media => ({
  value: line.value,
  mediaType: paramValues(line, 'MEDIATYPE')[0],
  types: typesOf(line),
  pref: Option.getOrUndefined(prefValueOf(line)),
  encoding: line.encoding,
});

const textListOf = (line: ContentLine): TextList => ({
  values: parseList(line.value),
  types: typesOf(line),
  pref: Option.getOrUndefined(prefValueOf(line)),
  encoding: line.encoding,
});

const parseName = (value: string, encoding: Option.Option<string>): Name => {
  const parts = components(value);
  return {
    family: Option.getOrUndefined(component(parts, 0)),
    given: Option.getOrUndefined(component(parts, 1)),
    additional: Option.getOrUndefined(component(parts, 2)),
    prefix: Option.getOrUndefined(component(parts, 3)),
    suffix: Option.getOrUndefined(component(parts, 4)),
    encoding: Option.getOrUndefined(encoding),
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
    pref: Option.getOrUndefined(prefValueOf(line)),
    encoding: line.encoding,
  };
};

const addOrganization = (draft: Draft, line: ContentLine): void => {
  const won = draft.organization === undefined && draft.department === undefined;
  const parts = components(line.value);
  draft.organization ??= Option.getOrUndefined(component(parts, 0));
  draft.department ??= Option.getOrUndefined(component(parts, 1));
  if (won) draft.organizationEncoding = line.encoding;
};

// One handler per supported property. A property a version's document does not model (see MODELED_PROPERTIES below) is not dispatched to a handler:
// it is kept, in order, as a VCardExtension instead.
const PROPERTY_HANDLERS: Readonly<Record<string, (draft: Draft, line: ContentLine) => void>> = {
  FN: (draft, line) => {
    if (draft.formattedName === undefined) {
      draft.formattedName = unescapeText(line.value);
      draft.formattedNameEncoding = line.encoding;
    }
  },
  N: (draft, line) => {
    draft.name ??= parseName(line.value, Option.fromUndefinedOr(line.encoding));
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
    if (draft.title === undefined) {
      draft.title = unescapeText(line.value);
      draft.titleEncoding = line.encoding;
    }
  },
  ROLE: (draft, line) => {
    if (draft.role === undefined) {
      draft.role = unescapeText(line.value);
      draft.roleEncoding = line.encoding;
    }
  },
  LOGO: (draft, line) => {
    draft.logos.push(mediaOf(line));
  },
  ORG: (draft, line) => {
    addOrganization(draft, line);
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
    if (draft.note === undefined) {
      draft.note = unescapeText(line.value);
      draft.noteEncoding = line.encoding;
    }
  },
  PRODID: (draft, line) => {
    if (draft.productId === undefined) {
      draft.productId = unescapeText(line.value);
      draft.productIdEncoding = line.encoding;
    }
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
    if (draft.mailer === undefined) {
      draft.mailer = unescapeText(line.value);
      draft.mailerEncoding = line.encoding;
    }
  },
  CLASS: (draft, line) => {
    if (draft.classification === undefined) {
      draft.classification = unescapeText(line.value);
      draft.classificationEncoding = line.encoding;
    }
  },
  'SORT-STRING': (draft, line) => {
    if (draft.sortString === undefined) {
      draft.sortString = unescapeText(line.value);
      draft.sortStringEncoding = line.encoding;
    }
  },
  NAME: (draft, line) => {
    if (draft.cardName === undefined) {
      draft.cardName = unescapeText(line.value);
      draft.cardNameEncoding = line.encoding;
    }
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
// 2.1 and LANG on 3.0 are deliberate deviations from strict per-version spec-faithfulness, for import compatibility.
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
  '2.1': /*@__PURE__*/ new Set([...COMMON_MODELED, 'EMAIL', 'LABEL', 'MAILER', 'AGENT']),
  '3.0': /*@__PURE__*/ new Set([
    ...COMMON_MODELED,
    'LANG',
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
  '4.0': /*@__PURE__*/ new Set([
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

// Quoted-printable is a 2.1/3.0 encoding: on those versions the value is decoded (as UTF-8) before any further reading, and the encoding is carried
// on the line so handlers and extensions can preserve it. On 4.0 the parameter is left alone.
const effectiveLine = (line: ContentLine, version: string): ContentLine =>
  version !== '2.1' && version !== '3.0'
    ? line
    : Option.match(quotedPrintableEncodingOf(line), {
        onNone: () => line,
        onSome: encoding => ({ ...line, value: decodeQuotedPrintable(line.value), encoding }),
      });

// Dispatches the collected properties once VERSION is known: modeled properties go to their handler, the rest are kept as extensions in order. An
// unsupported or missing version models nothing precisely, so every handled property is dispatched and the card still fails validation below.
const dispatchContent = (state: CardState): void => {
  const modeled = state.version === undefined ? undefined : MODELED_PROPERTIES[state.version];
  for (const rawLine of state.content) {
    const line = effectiveLine(rawLine, state.version ?? '');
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
  formattedNameEncoding: draft.formattedNameEncoding,
  titleEncoding: draft.titleEncoding,
  roleEncoding: draft.roleEncoding,
  organizationEncoding: draft.organizationEncoding,
  noteEncoding: draft.noteEncoding,
});

const toVCard21 = (draft: Draft, formattedName: string): Card21 => ({
  version: '2.1',
  ...commonFields(draft, formattedName),
  emails: draft.emails,
  labels: draft.labels,
  mailer: draft.mailer,
  mailerEncoding: draft.mailerEncoding,
  agents: draft.agents,
});

const toVCard30 = (draft: Draft, formattedName: string): Card30 => ({
  version: '3.0',
  ...commonFields(draft, formattedName),
  nicknames: draft.nicknames,
  emails: draft.emails,
  languages: draft.languages,
  labels: draft.labels,
  mailer: draft.mailer,
  mailerEncoding: draft.mailerEncoding,
  agents: draft.agents,
  classification: draft.classification,
  classificationEncoding: draft.classificationEncoding,
  categories: draft.categories,
  productId: draft.productId,
  productIdEncoding: draft.productIdEncoding,
  sortString: draft.sortString,
  sortStringEncoding: draft.sortStringEncoding,
  cardName: draft.cardName,
  cardNameEncoding: draft.cardNameEncoding,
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

// The public parsers hand back a deferred Effect so callers compose with `Effect.mapError` and friends
// directly, without lifting a Result at every call site. Parsing still runs when the Effect does.
const asEffect = <A>(parse: () => Result.Result<A, string>): Effect.Effect<A, string> => Effect.suspend(() => Effect.fromResult(parse()));

/**
 * @description Parses vCard 2.1 content, rejecting a card that declares another version. Deferred: the parse runs when the effect does, and fails
 * with the first parse error, so callers compose with `Effect.mapError` directly.
 */
export const parseVCard21 = (input: string): Effect.Effect<Card21, string> => asEffect(() => parseAs(input, '2.1', toVCard21));

/**
 * @description Parses vCard 3.0 content, rejecting a card that declares another version. Deferred, and fails with the first parse error.
 */
export const parseVCard30 = (input: string): Effect.Effect<Card30, string> => asEffect(() => parseAs(input, '3.0', toVCard30));

/**
 * @description Parses vCard 4.0 content, rejecting a card that declares another version. Deferred, and fails with the first parse error.
 */
export const parseVCard40 = (input: string): Effect.Effect<Card40, string> => asEffect(() => parseAs(input, '4.0', toVCard40));

/**
 * @description Parses any supported vCard into the document type matching its `VERSION`. Deferred, and fails with the first parse error.
 */
const projectParsed = (parsed: ParsedCard): Card21 | Card30 | Card40 => {
  const { draft, formattedName, version } = parsed;
  if (version === '2.1') return toVCard21(draft, formattedName);
  if (version === '3.0') return toVCard30(draft, formattedName);
  return toVCard40(draft, formattedName);
};

export const parseVCard = (input: string): Effect.Effect<Card21 | Card30 | Card40, string> =>
  asEffect(() => {
    const parsed = parseCard(input);
    if (Result.isFailure(parsed)) return Result.fail(parsed.failure);
    return Result.succeed(projectParsed(parsed.success));
  });

/**
 * @description The outcome of importing a possibly multi-card file: the cards that decoded, and one issue per card (or stray line) that did not.
 */
export interface ParsedVCards {
  readonly cards: Array<VCardEncoded>;
  readonly issues: Array<typeof VCardImportIssue.Encoded>;
}

const firstLineNumberOf = (message: string, fallback: number): number => {
  const digits = /Line (\d+):/.exec(message)?.[1];
  return digits === undefined ? fallback : Number.parseInt(digits, 10);
};

interface BlockState {
  block: Array<UnfoldedLine>;
  blockCount: number;
  readonly cards: Array<VCardEncoded>;
  readonly issues: Array<Issue>;
}

const finishBlock = (state: BlockState, lines: ReadonlyArray<UnfoldedLine>): void => {
  const firstLine = lines.at(0);
  if (firstLine === undefined) return;
  const cardIndex = state.blockCount;
  state.blockCount++;
  const parsed = parseCardLines(lines);
  if (Result.isSuccess(parsed)) state.cards.push(projectParsed(parsed.success));
  else state.issues.push({ message: parsed.failure, line: firstLineNumberOf(parsed.failure, firstLine.line), cardIndex });
};

const advanceBlock = (state: BlockState, line: UnfoldedLine): void => {
  const parsed = parseContentLine(line.text);
  if (Option.isNone(parsed)) {
    if (state.block.length > 0) state.block.push(line);
    else state.issues.push({ message: `Line ${line.line}: expected "name:value", got "${line.text}".`, line: line.line });
    return;
  }
  const content = parsed.value;
  const boundary = String.toUpperCase(String.trim(content.value));
  if (content.name === 'BEGIN' && boundary === 'VCARD') {
    finishBlock(state, state.block);
    state.block = [line];
    return;
  }
  if (state.block.length === 0) {
    state.issues.push({ message: `Line ${line.line}: property "${content.name}" appears outside a vCard block.`, line: line.line });
    return;
  }
  state.block.push(line);
  if (content.name === 'END' && boundary === 'VCARD') {
    finishBlock(state, state.block);
    state.block = [];
  }
};

/**
 * @description Parses every `BEGIN:VCARD` block in a file independently. Good cards decode; a malformed card becomes an issue (with its card index
 * and, where the failure carries one, its line in the input) instead of failing the file. Content outside a block is reported per line, and a file
 * with no vCard block yields zero cards plus issues — never a crash.
 */
export const parseVCards = (input: string): ParsedVCards => {
  const state: BlockState = { block: [], blockCount: 0, cards: [], issues: [] };
  for (const line of unfoldLines(input)) {
    if (!String.isEmpty(line.text)) advanceBlock(state, line);
  }
  finishBlock(state, state.block);
  if (state.blockCount === 0) state.issues.push({ message: 'No vCard block found.' });
  return { cards: state.cards, issues: state.issues };
};

interface Parameterized {
  readonly types: ReadonlyArray<string>;
  readonly pref?: number | undefined;
  readonly encoding?: string | undefined;
}

interface EntryLike extends Parameterized {
  readonly value: string;
}

interface MediaLike extends EntryLike {
  readonly mediaType?: string | undefined;
}

const paramsOf = (entry: Parameterized, version: string): string =>
  formatParams(entry.types, Option.fromUndefinedOr(entry.pref), Option.fromUndefinedOr(entry.encoding), version);

const encodingParamOf = (encoding: Option.Option<string>): string =>
  Option.match(encoding, { onNone: () => '', onSome: value => `;ENCODING=${quoteParam(value)}` });

// The written form of an already-escaped value: quoted-printable when the property carried that encoding, plain otherwise.
const writtenValue = (escaped: string, encoding: Option.Option<string>): string =>
  Option.match(encoding, { onNone: () => escaped, onSome: () => encodeQuotedPrintable(escaped) });

const textLine = (name: string, value: Option.Option<string>, encoding: Option.Option<string> = Option.none()): Array<string> =>
  Option.match(value, { onNone: () => [], onSome: text => [`${name}${encodingParamOf(encoding)}:${writtenValue(escapeText(text), encoding)}`] });

const rawLine = (name: string, value: Option.Option<string>): Array<string> =>
  Option.match(value, { onNone: () => [], onSome: text => [`${name}:${text}`] });

const textEntries = (name: string, entries: ReadonlyArray<EntryLike>, version: string, extra = ''): Array<string> =>
  Array.map(
    entries,
    entry => `${name}${extra}${paramsOf(entry, version)}:${writtenValue(escapeText(entry.value), Option.fromUndefinedOr(entry.encoding))}`
  );

const rawEntries = (name: string, entries: ReadonlyArray<EntryLike>, version: string): Array<string> =>
  Array.map(entries, entry => `${name}${paramsOf(entry, version)}:${writtenValue(entry.value, Option.fromUndefinedOr(entry.encoding))}`);

const mediaLines = (name: string, entries: ReadonlyArray<MediaLike>, version: string): Array<string> =>
  Array.map(
    entries,
    entry =>
      `${name}${entry.mediaType === undefined ? '' : `;MEDIATYPE=${quoteParam(entry.mediaType)}`}${paramsOf(entry, version)}:${writtenValue(entry.value, Option.fromUndefinedOr(entry.encoding))}`
  );

const textListLines = (name: string, lists: ReadonlyArray<typeof VCardTextList.Encoded>, version: string): Array<string> =>
  Array.map(
    lists,
    list =>
      `${name}${paramsOf(list, version)}:${writtenValue(Array.join(Array.map(list.values, escapeText), ','), Option.fromUndefinedOr(list.encoding))}`
  );

const nameLine = (name: Option.Option<typeof VCardName.Encoded>): Array<string> =>
  Option.match(name, {
    onNone: () => [],
    onSome: value => {
      const joined = Array.join(
        Array.map([value.family, value.given, value.additional, value.prefix, value.suffix], part => (part === undefined ? '' : escapeText(part))),
        ';'
      );
      return [`N${encodingParamOf(Option.fromUndefinedOr(value.encoding))}:${writtenValue(joined, Option.fromUndefinedOr(value.encoding))}`];
    },
  });

const extensionLines = (extensions: ReadonlyArray<Extension>, quotedPrintable: boolean): Array<string> =>
  Array.map(extensions, extension => {
    const encoded =
      quotedPrintable &&
      Array.some(
        extension.params,
        parameter =>
          parameter.name === 'ENCODING' && Array.some(parameter.values, value => String.toUpperCase(String.trim(value)) === 'QUOTED-PRINTABLE')
      );
    return `${extension.name}${Array.join(
      Array.map(extension.params, parameter => `;${parameter.name}=${Array.join(Array.map(parameter.values, quoteParam), ',')}`),
      ''
    )}:${writtenValue(extension.value, encoded ? Option.some('QUOTED-PRINTABLE') : Option.none())}`;
  });

const addressLines = (addresses: ReadonlyArray<typeof VCardAddress.Encoded>, version: string): Array<string> =>
  Array.map(addresses, address => {
    const joined = Array.join(
      Array.map([address.poBox, address.extended, address.street, address.locality, address.region, address.postalCode, address.country], part =>
        part === undefined ? '' : escapeText(part)
      ),
      ';'
    );
    return `ADR${paramsOf(address, version)}:${writtenValue(joined, Option.fromUndefinedOr(address.encoding))}`;
  });

const commonLines = (card: VCardEncoded, telExtra: string): Array<string> => {
  const organization =
    card.organization === undefined && card.department === undefined
      ? undefined
      : `${escapeText(card.organization ?? '')}${card.department === undefined ? '' : `;${escapeText(card.department)}`}`;
  return [
    `FN${encodingParamOf(Option.fromUndefinedOr(card.formattedNameEncoding))}:${writtenValue(escapeText(card.formattedName), Option.fromUndefinedOr(card.formattedNameEncoding))}`,
    ...nameLine(Option.fromUndefinedOr(card.name)),
    ...(organization === undefined
      ? []
      : [
          `ORG${encodingParamOf(Option.fromUndefinedOr(card.organizationEncoding))}:${writtenValue(organization, Option.fromUndefinedOr(card.organizationEncoding))}`,
        ]),
    ...textLine('TITLE', Option.fromUndefinedOr(card.title), Option.fromUndefinedOr(card.titleEncoding)),
    ...textLine('ROLE', Option.fromUndefinedOr(card.role), Option.fromUndefinedOr(card.roleEncoding)),
    ...textEntries('TEL', card.telephones, card.version, telExtra),
    ...addressLines(card.addresses, card.version),
    ...rawEntries('URL', card.urls, card.version),
    ...mediaLines('PHOTO', card.photos, card.version),
    ...mediaLines('LOGO', card.logos, card.version),
    ...mediaLines('SOUND', card.sounds, card.version),
    ...mediaLines('KEY', card.keys, card.version),
    ...rawLine('BDAY', Option.fromUndefinedOr(card.birthday)),
    ...rawLine('TZ', Option.fromUndefinedOr(card.timezone)),
    ...rawLine('GEO', Option.fromUndefinedOr(card.geo)),
    ...textLine('NOTE', Option.fromUndefinedOr(card.note), Option.fromUndefinedOr(card.noteEncoding)),
    ...rawLine('REV', Option.fromUndefinedOr(card.rev)),
    ...rawLine('UID', Option.fromUndefinedOr(card.uid)),
  ];
};

/**
 * @description Formats a vCard 2.1 document as vCard 2.1 text.
 */
export const formatVCard21 = (card: typeof VCard21.Encoded): string =>
  foldLines([
    'BEGIN:VCARD',
    'VERSION:2.1',
    ...commonLines(card, ''),
    ...textEntries('EMAIL', card.emails, '2.1'),
    ...textEntries('LABEL', card.labels, '2.1'),
    ...textLine('MAILER', Option.fromUndefinedOr(card.mailer), Option.fromUndefinedOr(card.mailerEncoding)),
    ...rawEntries('AGENT', card.agents, '2.1'),
    ...extensionLines(card.extensions, true),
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
    ...textListLines('NICKNAME', card.nicknames, '3.0'),
    ...textEntries('EMAIL', card.emails, '3.0'),
    ...rawEntries('LANG', card.languages, '3.0'),
    ...textEntries('LABEL', card.labels, '3.0'),
    ...textLine('MAILER', Option.fromUndefinedOr(card.mailer), Option.fromUndefinedOr(card.mailerEncoding)),
    ...rawEntries('AGENT', card.agents, '3.0'),
    ...textLine('CLASS', Option.fromUndefinedOr(card.classification), Option.fromUndefinedOr(card.classificationEncoding)),
    ...textListLines('CATEGORIES', card.categories, '3.0'),
    ...textLine('PRODID', Option.fromUndefinedOr(card.productId), Option.fromUndefinedOr(card.productIdEncoding)),
    ...textLine('SORT-STRING', Option.fromUndefinedOr(card.sortString), Option.fromUndefinedOr(card.sortStringEncoding)),
    ...textLine('NAME', Option.fromUndefinedOr(card.cardName), Option.fromUndefinedOr(card.cardNameEncoding)),
    ...rawLine('PROFILE', Option.fromUndefinedOr(card.profile)),
    ...rawLine('SOURCE', Option.fromUndefinedOr(card.source)),
    ...extensionLines(card.extensions, true),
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
    ...textListLines('NICKNAME', card.nicknames, '4.0'),
    ...rawLine('ANNIVERSARY', Option.fromUndefinedOr(card.anniversary)),
    ...rawLine('GENDER', Option.fromUndefinedOr(card.gender)),
    ...textEntries('EMAIL', card.emails, '4.0'),
    ...rawEntries('IMPP', card.impps, '4.0'),
    ...rawEntries('LANG', card.languages, '4.0'),
    ...rawEntries('MEMBER', card.members, '4.0'),
    ...rawEntries('RELATED', card.related, '4.0'),
    ...textListLines('CATEGORIES', card.categories, '4.0'),
    ...rawLine('PRODID', Option.fromUndefinedOr(card.productId)),
    ...Array.map(card.clientPidMaps, map => `CLIENTPIDMAP:${map}`),
    ...rawLine('FBURL', Option.fromUndefinedOr(card.fburl)),
    ...rawLine('CALADRURI', Option.fromUndefinedOr(card.caladruri)),
    ...rawLine('CALURI', Option.fromUndefinedOr(card.caluri)),
    ...rawEntries('XML', card.xmls, '4.0'),
    ...rawLine('SOURCE', Option.fromUndefinedOr(card.source)),
    ...textLine('KIND', Option.fromUndefinedOr(card.kind)),
    ...extensionLines(card.extensions, false),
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

/**
 * @description Formats several documents as one multi-card file, each in its own version, concatenated.
 */
export const formatVCards = (cards: ReadonlyArray<VCardEncoded>): string => Array.join(Array.map(cards, formatVCard), '');
