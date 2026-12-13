/**
 * @description The vCard text layer: unfolding content lines, reading properties and their parameters, resolving text escapes, and writing vCard 4.0
 * back out. The contact model lives in `./schema.ts`; the public codec in `./codec.ts` composes the two.
 */
import { Array, Option, Result, String } from 'effect';

import { Contact, ContactAddress, ContactEntry, ContactName, ContactPhoto } from './schema.ts';

const OUTPUT_VERSION = '4.0';
const FOLD_LIMIT = 75;
const TEL_SCHEME = /^tel:/i;

const isSupportedVersion = (version: string): boolean => version === '2.1' || version === '3.0' || version === '4.0';

type ContactValue = typeof Contact.Encoded;
type NameValue = typeof ContactName.Encoded;
type EntryValue = typeof ContactEntry.Encoded;
type AddressValue = typeof ContactAddress.Encoded;
type PhotoValue = typeof ContactPhoto.Encoded;

interface ContentLine {
  readonly name: string;
  readonly params: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly value: string;
}

interface Draft {
  version: string | undefined;
  formattedName: string | undefined;
  name: ContactName | undefined;
  nicknames: Array<string>;
  organization: string | undefined;
  department: string | undefined;
  title: string | undefined;
  role: string | undefined;
  emails: Array<ContactEntry>;
  phones: Array<ContactEntry>;
  addresses: Array<ContactAddress>;
  urls: Array<ContactEntry>;
  impps: Array<ContactEntry>;
  photos: Array<ContactPhoto>;
  uid: string | undefined;
  rev: string | undefined;
  birthday: string | undefined;
  note: string | undefined;
}

const makeDraft = (): Draft => ({
  version: undefined,
  formattedName: undefined,
  name: undefined,
  nicknames: [],
  organization: undefined,
  department: undefined,
  title: undefined,
  role: undefined,
  emails: [],
  phones: [],
  addresses: [],
  urls: [],
  impps: [],
  photos: [],
  uid: undefined,
  rev: undefined,
  birthday: undefined,
  note: undefined,
});

// Index of the first `target` outside a double-quoted section, or -1. Parameter values may be quoted and may contain `:` and `;` inside the quotes.
const indexOutsideQuotes = (input: string, target: string): number => {
  let quoted = false;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === '"') quoted = !quoted;
    else if (char === target && !quoted) return index;
  }
  return -1;
};

const splitOutsideQuotes = (input: string, separator: string): Array<string> => {
  const parts: Array<string> = [];
  let start = 0;
  let quoted = false;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === '"') quoted = !quoted;
    else if (char === separator && !quoted) {
      parts.push(String.slice(start, index)(input));
      start = index + 1;
    }
  }
  parts.push(String.slice(start)(input));
  return parts;
};

const unquote = (value: string): string =>
  value.length >= 2 && String.startsWith('"')(value) && String.endsWith('"')(value) ? String.slice(1, -1)(value) : value;

// One physical line per entry, with folded continuations (a line starting with space or tab) joined back onto the previous line.
const unfold = (input: string): Array<string> => {
  const lines = String.split(/\r\n|\r|\n/)(String.replace(/^\uFEFF/, '')(input));
  const unfolded: Array<string> = [];
  for (const line of lines) {
    const first = line[0];
    const previous = unfolded.at(-1);
    if ((first === ' ' || first === '\t') && previous !== undefined) {
      unfolded[unfolded.length - 1] = previous + String.slice(1)(line);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
};

const addParam = (params: Record<string, Array<string>>, name: string, values: ReadonlyArray<string>): void => {
  const existing = params[name];
  if (existing === undefined) params[name] = [...values];
  else existing.push(...values);
};

// `[group.]name *(";" param) ":" value`. Parameters without `=` are bare 2.1 values and count as TYPE, e.g. `TEL;HOME;VOICE`.
const parseContentLine = (line: string): Option.Option<ContentLine> => {
  const colon = indexOutsideQuotes(line, ':');
  if (colon < 0) return Option.none();

  const head = String.slice(0, colon)(line);
  const value = String.slice(colon + 1)(line);
  const segments = splitOutsideQuotes(head, ';');
  const first = segments[0];
  if (first === undefined) return Option.none();

  const dot = String.lastIndexOf('.')(first);
  const name = String.toUpperCase(Option.match(dot, { onNone: () => first, onSome: index => String.slice(index + 1)(first) }));
  if (name === '') return Option.none();

  const params: Record<string, Array<string>> = {};
  for (const segment of segments.slice(1)) {
    const equals = indexOutsideQuotes(segment, '=');
    if (equals < 0) {
      addParam(params, 'TYPE', [unquote(segment)]);
      continue;
    }
    addParam(
      params,
      String.toUpperCase(String.slice(0, equals)(segment)),
      Array.map(splitOutsideQuotes(String.slice(equals + 1)(segment), ','), unquote)
    );
  }

  return Option.some({ name, params, value });
};

const paramValues = (line: ContentLine, name: string): ReadonlyArray<string> => line.params[name] ?? [];

// TYPE is a list, and quoted lists such as `TYPE="work,voice"` are common even though the RFC calls that one value.
const typesOf = (line: ContentLine): Array<string> =>
  Array.filter(
    Array.flatMap(paramValues(line, 'TYPE'), type => Array.map(String.split(type, ','), entry => String.toLowerCase(String.trim(entry)))),
    type => type !== ''
  );

const prefOf = (line: ContentLine): Option.Option<number> => {
  const raw = paramValues(line, 'PREF')[0];
  return raw === undefined || !/^\d+$/.test(raw) ? Option.none() : Option.some(Number.parseInt(raw, 10));
};

const unescapeText = (value: string): string => {
  let unescaped = '';
  for (let index = 0; index < value.length; index++) {
    const char = value[index]!;
    const next = value[index + 1];
    if (char !== '\\' || next === undefined) {
      unescaped += char;
      continue;
    }
    index++;
    unescaped += next === 'n' || next === 'N' ? '\n' : next;
  }
  return unescaped;
};

const escapeText = (value: string): string => {
  let escaped = '';
  for (const char of value) {
    if (char === '\\') escaped += '\\\\';
    else if (char === '\n') escaped += '\\n';
    else if (char === ',') escaped += '\\,';
    else if (char === ';') escaped += '\\;';
    else escaped += char;
  }
  return escaped;
};

// Split on a structured-value separator without splitting escaped separators (`\;` stays inside its component).
const splitEscaped = (value: string, separator: string): Array<string> => {
  const parts: Array<string> = [];
  let current = '';
  for (let index = 0; index < value.length; index++) {
    const char = value[index]!;
    const next = value[index + 1];
    if (char === '\\' && next !== undefined) {
      current += char + next;
      index++;
    } else if (char === separator) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
};

const components = (value: string): Array<string> => Array.map(splitEscaped(value, ';'), unescapeText);

const component = (parts: ReadonlyArray<string>, index: number): Option.Option<string> =>
  Option.fromUndefinedOr(parts[index]).pipe(Option.filter(part => part !== ''));

const parseName = (value: string): ContactName => {
  const parts = components(value);
  return ContactName.make({
    family: Option.getOrUndefined(component(parts, 0)),
    given: Option.getOrUndefined(component(parts, 1)),
    additional: Option.getOrUndefined(component(parts, 2)),
    prefix: Option.getOrUndefined(component(parts, 3)),
    suffix: Option.getOrUndefined(component(parts, 4)),
  });
};

const parseList = (value: string): Array<string> => Array.filter(Array.map(splitEscaped(value, ','), unescapeText), entry => entry !== '');

const parseEntry = (line: ContentLine, value: string): ContactEntry =>
  ContactEntry.make({ value, types: typesOf(line), pref: Option.getOrUndefined(prefOf(line)) });

const parseAddress = (line: ContentLine): ContactAddress => {
  const parts = components(line.value);
  return ContactAddress.make({
    poBox: Option.getOrUndefined(component(parts, 0)),
    extended: Option.getOrUndefined(component(parts, 1)),
    street: Option.getOrUndefined(component(parts, 2)),
    locality: Option.getOrUndefined(component(parts, 3)),
    region: Option.getOrUndefined(component(parts, 4)),
    postalCode: Option.getOrUndefined(component(parts, 5)),
    country: Option.getOrUndefined(component(parts, 6)),
    types: typesOf(line),
    pref: Option.getOrUndefined(prefOf(line)),
  });
};

const parsePhoto = (line: ContentLine): ContactPhoto =>
  ContactPhoto.make({
    value: line.value,
    mediaType: paramValues(line, 'MEDIATYPE')[0],
    types: typesOf(line),
    pref: Option.getOrUndefined(prefOf(line)),
  });

// One handler per supported property. Unknown properties and parameters are ignored: a Contact models the properties it knows.
const PROPERTY_HANDLERS: Readonly<Record<string, (draft: Draft, line: ContentLine) => void>> = {
  VERSION: (draft, line) => {
    draft.version ??= String.trim(line.value);
  },
  FN: (draft, line) => {
    draft.formattedName ??= unescapeText(line.value);
  },
  N: (draft, line) => {
    draft.name ??= parseName(line.value);
  },
  NICKNAME: (draft, line) => {
    draft.nicknames.push(...parseList(line.value));
  },
  ORG: (draft, line) => {
    const parts = components(line.value);
    draft.organization ??= Option.getOrUndefined(component(parts, 0));
    draft.department ??= Option.getOrUndefined(component(parts, 1));
  },
  TITLE: (draft, line) => {
    draft.title ??= unescapeText(line.value);
  },
  ROLE: (draft, line) => {
    draft.role ??= unescapeText(line.value);
  },
  EMAIL: (draft, line) => {
    draft.emails.push(parseEntry(line, unescapeText(line.value)));
  },
  TEL: (draft, line) => {
    draft.phones.push(parseEntry(line, String.replace(TEL_SCHEME, '')(unescapeText(line.value))));
  },
  ADR: (draft, line) => {
    draft.addresses.push(parseAddress(line));
  },
  URL: (draft, line) => {
    draft.urls.push(parseEntry(line, line.value));
  },
  IMPP: (draft, line) => {
    draft.impps.push(parseEntry(line, line.value));
  },
  PHOTO: (draft, line) => {
    draft.photos.push(parsePhoto(line));
  },
  UID: (draft, line) => {
    draft.uid ??= line.value;
  },
  REV: (draft, line) => {
    draft.rev ??= line.value;
  },
  BDAY: (draft, line) => {
    draft.birthday ??= unescapeText(line.value);
  },
  NOTE: (draft, line) => {
    draft.note ??= unescapeText(line.value);
  },
};

const applyLine = (draft: Draft, line: ContentLine): void => {
  PROPERTY_HANDLERS[line.name]?.(draft, line);
};

// The display name a card without FN implies from N, in the order a person reads it.
const composeName = (name: Option.Option<ContactName>): Option.Option<string> =>
  Option.flatMap(name, value => {
    const parts = Array.filterMap([value.prefix, value.given, value.additional, value.family, value.suffix], part =>
      part === undefined || part === '' ? Result.failVoid : Result.succeed(part)
    );
    const composed = String.trim(Array.join(parts, ' '));
    return composed === '' ? Option.none() : Option.some(composed);
  });

interface ParseState {
  readonly errors: Array<string>;
  readonly draft: Draft;
  started: boolean;
  ended: boolean;
}

const makeState = (): ParseState => ({ errors: [], draft: makeDraft(), started: false, ended: false });

const handleBoundary = (state: ParseState, line: ContentLine, lineNumber: number): void => {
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

const handleLine = (state: ParseState, raw: string, lineNumber: number): void => {
  const parsed = parseContentLine(raw);
  if (Option.isNone(parsed)) {
    state.errors.push(`Line ${lineNumber}: expected "name:value", got "${raw}".`);
    return;
  }

  const line = parsed.value;
  if (line.name === 'BEGIN' || line.name === 'END') {
    handleBoundary(state, line, lineNumber);
    return;
  }

  if (!state.started) {
    state.errors.push(`Line ${lineNumber}: property "${line.name}" appears before BEGIN:VCARD.`);
    return;
  }
  if (state.ended) {
    state.errors.push(`Line ${lineNumber}: property "${line.name}" appears after END:VCARD.`);
    return;
  }

  applyLine(state.draft, line);
};

const finish = (state: ParseState): Result.Result<Contact, string> => {
  const { draft, errors } = state;
  if (!state.started) errors.push('Missing BEGIN:VCARD.');
  if (!state.ended) errors.push('Missing END:VCARD.');

  if (draft.version === undefined) {
    errors.push('Missing VERSION property.');
  } else if (!isSupportedVersion(draft.version)) {
    errors.push(`Unsupported vCard version "${draft.version}". Expected 2.1, 3.0 or 4.0.`);
  }

  const formattedName = draft.formattedName ?? Option.fromUndefinedOr(draft.name).pipe(composeName, Option.getOrUndefined);
  if (formattedName === undefined) {
    errors.push('Missing FN property.');
    return Result.fail(Array.join(errors, ' '));
  }
  if (errors.length > 0) return Result.fail(Array.join(errors, ' '));

  return Result.succeed(
    Contact.make({
      formattedName,
      name: draft.name,
      nicknames: draft.nicknames,
      organization: draft.organization,
      department: draft.department,
      title: draft.title,
      role: draft.role,
      emails: draft.emails,
      phones: draft.phones,
      addresses: draft.addresses,
      urls: draft.urls,
      impps: draft.impps,
      photos: draft.photos,
      uid: draft.uid,
      rev: draft.rev,
      birthday: draft.birthday,
      note: draft.note,
    })
  );
};

/**
 * @description Parses one vCard into a {@link Contact}, collecting every problem it finds. The card may be vCard 2.1, 3.0 or 4.0 text.
 */
export const parseVCard = (input: string): Result.Result<Contact, string> => {
  const state = makeState();
  const lines = unfold(input);
  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]!;
    if (!String.isEmpty(raw)) handleLine(state, raw, index + 1);
  }
  return finish(state);
};

const quoteParam = (value: string): string => (/^[A-Za-z0-9./+-]+$/.test(value) ? value : `"${value}"`);

const formatParams = (entry: EntryValue | AddressValue | PhotoValue): string => {
  const types = entry.types.length === 0 ? '' : `;TYPE=${Array.join(Array.map(entry.types, quoteParam), ',')}`;
  const pref = entry.pref === undefined ? '' : `;PREF=${entry.pref}`;
  return `${types}${pref}`;
};

const formatName = (name: NameValue): string =>
  Array.join(
    Array.map([name.family, name.given, name.additional, name.prefix, name.suffix], part => (part === undefined ? '' : escapeText(part))),
    ';'
  );

const formatAddress = (address: AddressValue): string =>
  `ADR${formatParams(address)}:${Array.join(
    Array.map([address.poBox, address.extended, address.street, address.locality, address.region, address.postalCode, address.country], part =>
      part === undefined ? '' : escapeText(part)
    ),
    ';'
  )}`;

const formatPhoto = (photo: PhotoValue): string =>
  `PHOTO${photo.mediaType === undefined ? '' : `;MEDIATYPE=${quoteParam(photo.mediaType)}`}${formatParams(photo)}:${photo.value}`;

const formatIdentityLines = (contact: ContactValue): Array<string> => {
  const lines: Array<string> = [];
  if (contact.name !== undefined) lines.push(`N:${formatName(contact.name)}`);
  if (contact.nicknames.length > 0) lines.push(`NICKNAME:${Array.join(Array.map(contact.nicknames, escapeText), ',')}`);
  if (contact.organization !== undefined || contact.department !== undefined) {
    const department = contact.department === undefined ? '' : `;${escapeText(contact.department)}`;
    lines.push(`ORG:${escapeText(contact.organization ?? '')}${department}`);
  }
  if (contact.title !== undefined) lines.push(`TITLE:${escapeText(contact.title)}`);
  if (contact.role !== undefined) lines.push(`ROLE:${escapeText(contact.role)}`);
  return lines;
};

const formatCommunicationLines = (contact: ContactValue): Array<string> => {
  const lines: Array<string> = [];
  for (const email of contact.emails) lines.push(`EMAIL${formatParams(email)}:${escapeText(email.value)}`);
  for (const phone of contact.phones) lines.push(`TEL;VALUE=text${formatParams(phone)}:${escapeText(phone.value)}`);
  for (const address of contact.addresses) lines.push(formatAddress(address));
  for (const url of contact.urls) lines.push(`URL${formatParams(url)}:${url.value}`);
  for (const impp of contact.impps) lines.push(`IMPP${formatParams(impp)}:${impp.value}`);
  for (const photo of contact.photos) lines.push(formatPhoto(photo));
  return lines;
};

const formatMetadataLines = (contact: ContactValue): Array<string> => {
  const lines: Array<string> = [];
  if (contact.uid !== undefined) lines.push(`UID:${contact.uid}`);
  if (contact.rev !== undefined) lines.push(`REV:${contact.rev}`);
  if (contact.birthday !== undefined) lines.push(`BDAY:${contact.birthday}`);
  if (contact.note !== undefined) lines.push(`NOTE:${escapeText(contact.note)}`);
  return lines;
};

// UTF-8 octet length of one code point, so folding counts bytes rather than UTF-16 units.
const utf8Length = (char: string): number => {
  const codePoint = Option.getOrElse(String.codePointAt(char, 0), () => 0);
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x8_00) return 2;
  if (codePoint < 0x1_00_00) return 3;
  return 4;
};

// RFC 6350 folds a logical line by inserting CRLF + one space; continuation lines spend an octet on that space.
const foldLine = (line: string): string => {
  let folded = '';
  let current = '';
  let octets = 0;
  for (const char of line) {
    const size = utf8Length(char);
    if (octets + size > FOLD_LIMIT) {
      folded += `${current}\r\n `;
      current = '';
      octets = 1;
    }
    current += char;
    octets += size;
  }
  return folded + current;
};

/**
 * @description Formats a {@link Contact} as vCard 4.0 text: `FN`, `N`, `ORG`, `TITLE`, `ROLE`, every `EMAIL`, `TEL`, `ADR`, `URL`, `IMPP` and
 * `PHOTO`, `UID`, `REV`, `BDAY` and `NOTE`, with `TYPE` and `PREF` parameters, CRLF line endings and folded long lines.
 */
export const formatVCard = (contact: typeof Contact.Encoded): string => {
  const lines: Array<string> = [
    'BEGIN:VCARD',
    `VERSION:${OUTPUT_VERSION}`,
    `FN:${escapeText(contact.formattedName)}`,
    ...formatIdentityLines(contact),
    ...formatCommunicationLines(contact),
    ...formatMetadataLines(contact),
    'END:VCARD',
  ];

  return `${Array.join(Array.map(lines, foldLine), '\r\n')}\r\n`;
};
