/**
 * @description The vCard text layer shared by every version: unfolding content lines, reading properties and their parameters, resolving text
 * escapes, splitting structured values, and folding written lines.
 */

import * as Array from 'effect/Array';
import * as Function from 'effect/Function';
import * as Num from 'effect/Number';
import * as Option from 'effect/Option';
import * as String from 'effect/String';

/**
 * @description One parameter of a content line, in written order. Bare 2.1 parameters count as `TYPE`.
 */
export interface ContentParameter {
  readonly name: string;
  readonly values: ReadonlyArray<string>;
}

/**
 * @description One unfolded vCard content line: `[group.]name *(";" param) ":" value`, with the parameters collected by name and in written order.
 */
export interface ContentLine {
  readonly name: string;
  readonly params: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly parameters: ReadonlyArray<ContentParameter>;
  readonly value: string;
  /**
   * @description The applicable value encoding (`QUOTED-PRINTABLE`) when the line carried one and it was decoded, otherwise undefined.
   */
  readonly encoding?: string | undefined;
}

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

// Whether a logical line (still folded parts aside) declares quoted-printable encoding, so its soft breaks can be resolved while unfolding.
const isQuotedPrintableLine = (line: string): boolean => {
  const colon = indexOutsideQuotes(line, ':');
  const head = colon < 0 ? line : String.slice(0, colon)(line);
  return /ENCODING="?QUOTED-PRINTABLE"?/i.test(head);
};

/**
 * @description One unfolded logical line, with the 1-based number of the first physical line it came from.
 */
export interface UnfoldedLine {
  readonly text: string;
  readonly line: number;
}

/**
 * @description Splits vCard text into logical lines, joining folded continuations (a line starting with space or tab) onto the previous line and
 * dropping a leading byte-order mark.
 */
export const unfoldLines = (input: string): Array<UnfoldedLine> => {
  const lines = String.split(/\r\n|\r|\n/)(String.replace(/^\uFEFF/, '')(input));
  const unfolded: Array<UnfoldedLine> = [];
  for (const [index, line] of lines.entries()) {
    const first = line[0];
    const previous = unfolded.at(-1);
    if ((first === ' ' || first === '\t') && previous !== undefined) {
      // A quoted-printable soft break is a trailing `=` at the fold: it carries nothing and is dropped, unlike a fold after a complete `=XX`.
      const base = isQuotedPrintableLine(previous.text) && String.endsWith('=')(previous.text) ? String.slice(0, -1)(previous.text) : previous.text;
      unfolded[unfolded.length - 1] = { text: base + String.slice(1)(line), line: previous.line };
    } else {
      unfolded.push({ text: line, line: index + 1 });
    }
  }
  return unfolded;
};

const addParam = (params: Record<string, Array<string>>, name: string, values: ReadonlyArray<string>): void => {
  const existing = params[name];
  if (existing === undefined) params[name] = [...values];
  else existing.push(...values);
};

/**
 * @description Parses one unfolded content line. Parameters without `=` are bare 2.1 values and count as `TYPE`, e.g. `TEL;HOME;VOICE`.
 */
export const parseContentLine = (line: string): Option.Option<ContentLine> => {
  const colon = indexOutsideQuotes(line, ':');
  if (colon < 0) return Option.none();

  const head = String.slice(0, colon)(line);
  const value = String.slice(colon + 1)(line);
  const segments = splitOutsideQuotes(head, ';');
  const first = segments[0];
  if (first === undefined) return Option.none();

  const dot = String.lastIndexOf('.')(first);
  const name = dot.pipe(Option.match({ onNone: () => first, onSome: index => String.slice(index + 1)(first) }), String.toUpperCase);
  if (name === '') return Option.none();

  const params: Record<string, Array<string>> = {};
  const parameters: Array<ContentParameter> = [];
  for (const segment of segments.slice(1)) {
    const equals = indexOutsideQuotes(segment, '=');
    if (equals < 0) {
      const parameter: ContentParameter = { name: 'TYPE', values: [unquote(segment)] };
      parameters.push(parameter);
      addParam(params, parameter.name, parameter.values);
      continue;
    }
    const parameter: ContentParameter = {
      name: String.toUpperCase(String.slice(0, equals)(segment)),
      values: Array.map(splitOutsideQuotes(String.slice(equals + 1)(segment), ','), unquote),
    };
    parameters.push(parameter);
    addParam(params, parameter.name, parameter.values);
  }

  return Option.some({ name, params, parameters, value });
};

/**
 * @description Every value of one parameter, e.g. `paramValues(line, 'TYPE')`, or an empty array when it is absent.
 */
export const paramValues: { (line: ContentLine, name: string): ReadonlyArray<string>; (name: string): (line: ContentLine) => ReadonlyArray<string> } =
  Function.dual(2, (line: ContentLine, name: string): ReadonlyArray<string> => line.params[name] ?? []);

/**
 * @description The `TYPE` values of a line, lowercased. Quoted lists such as `TYPE="work,voice"` are split even though the RFC calls that one value.
 */
export const typesOf = (line: ContentLine): Array<string> =>
  Array.filter(
    Array.flatMap(paramValues(line, 'TYPE'), type => Array.map(String.split(type, ','), entry => String.toLowerCase(String.trim(entry)))),
    type => type !== ''
  );

/**
 * @description The `PREF` rank of a line, when it is an integer in the RFC 6350 range 1-100. Out-of-range values (`0` included) carry no preference.
 */
export const prefOf = (line: ContentLine): Option.Option<number> => {
  const raw = paramValues(line, 'PREF')[0];
  if (raw === undefined || !/^\d+$/.test(raw)) return Option.none();
  const rank = Number.parseInt(raw, 10);
  return Num.between({ minimum: 1, maximum: 100 })(rank) ? Option.some(rank) : Option.none();
};

/**
 * @description The `ENCODING` of a line when it is quoted-printable (case-insensitive), normalized to `QUOTED-PRINTABLE`.
 */
export const quotedPrintableEncodingOf = (line: ContentLine): Option.Option<string> =>
  Array.some(paramValues(line, 'ENCODING'), value => String.toUpperCase(String.trim(value)) === 'QUOTED-PRINTABLE')
    ? Option.some('QUOTED-PRINTABLE')
    : Option.none();

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

/**
 * @description Decodes a quoted-printable value: `=XX` sequences become bytes, decoded as UTF-8 (the only charset scope; a `CHARSET` parameter is
 * ignored). A stray `=` not followed by two hex digits is a soft break and carries nothing.
 */
export const decodeQuotedPrintable = (value: string): string => {
  const bytes: Array<number> = [];
  for (let index = 0; index < value.length;) {
    const char = String.slice(index, index + 1)(value);
    if (char === '=') {
      const hex = String.slice(index + 1, index + 3)(value);
      if (/^[0-9A-Fa-f]{2}$/.test(hex)) {
        bytes.push(Number.parseInt(hex, 16));
        index += 3;
      } else {
        index += 1;
      }
      continue;
    }
    const codePoint = Option.getOrElse(String.codePointAt(value, index), () => 0);
    const width = codePoint < 0x1_00_00 ? 1 : 2;
    bytes.push(...textEncoder.encode(String.slice(index, index + width)(value)));
    index += width;
  }
  return textDecoder.decode(Uint8Array.from(bytes));
};

/**
 * @description Encodes a value as quoted-printable over its UTF-8 bytes: `=` and every byte outside printable ASCII (space excepted) become `=XX`.
 */
export const encodeQuotedPrintable = (value: string): string => {
  let encoded = '';
  for (const byte of textEncoder.encode(value)) {
    if (byte === 0x3d) encoded += '=3D';
    else if (byte === 0x20 || Num.between({ minimum: 0x21, maximum: 0x7e })(byte)) encoded += globalThis.String.fromCodePoint(byte);
    else {
      const hex = byte.toString(16);
      encoded += `=${String.toUpperCase(hex.length === 1 ? `0${hex}` : hex)}`;
    }
  }
  return encoded;
};

/**
 * @description Resolves vCard text escapes: `\\n`/`\\N` to a newline, and `\\,`, `\\;`, `\\\\` to the character itself.
 */
export const unescapeText = (value: string): string => {
  let unescaped = '';
  for (let index = 0; index < value.length; index++) {
    const char = String.slice(index, index + 1)(value);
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

/**
 * @description Escapes backslash, newline, comma and semicolon as vCard text escapes, so {@link unescapeText} restores them.
 */
export const escapeText = (value: string): string => {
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

/**
 * @description Splits a structured value on a separator without splitting escaped separators, so `\\;` stays inside its component.
 */
export const splitEscaped: { (value: string, separator: string): Array<string>; (separator: string): (value: string) => Array<string> } =
  Function.dual(2, (value: string, separator: string): Array<string> => {
    const parts: Array<string> = [];
    let current = '';
    for (let index = 0; index < value.length; index++) {
      const char = String.slice(index, index + 1)(value);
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
  });

/**
 * @description The components of a structured value (`N`, `ADR`, `ORG`), split on `;` and unescaped.
 */
export const components = (value: string): Array<string> => Array.map(splitEscaped(value, ';'), unescapeText);

/**
 * @description One non-empty component of a structured value, as an `Option`.
 */
export const component: {
  (parts: ReadonlyArray<string>, index: number): Option.Option<string>;
  (index: number): (parts: ReadonlyArray<string>) => Option.Option<string>;
} = Function.dual(2, (parts: ReadonlyArray<string>, index: number): Option.Option<string> =>
  Option.fromUndefinedOr(parts[index]).pipe(Option.filter(part => part !== ''))
);

/**
 * @description Quotes a parameter value when it contains characters a bare parameter value cannot carry.
 */
export const quoteParam = (value: string): string => (/^[A-Za-z0-9./+-]+$/.test(value) ? value : `"${value}"`);

/**
 * @description Writes the `TYPE`, `PREF` and `ENCODING` parameters shared by every repeatable property, spelled for the document `version`: on 4.0
 * the numeric preference is a standalone `PREF` parameter and there is never a `pref` type (RFC 6350), e.g. `;TYPE=work;PREF=1`; on 2.1/3.0 there is
 * no `PREF` parameter, so preference is a merged `TYPE=pref`, e.g. `;TYPE=work,pref`, and a rank above 1 collapses to it (those versions distinguish
 * only preferred from not). A `pref` type with no valid explicit rank means rank 1 on 4.0.
 */
export const formatParams: {
  (types: ReadonlyArray<string>, pref: Option.Option<number>, encoding: Option.Option<string>, version: string): string;
  (pref: Option.Option<number>, encoding: Option.Option<string>, version: string): (types: ReadonlyArray<string>) => string;
} = Function.dual(4, (types: ReadonlyArray<string>, pref: Option.Option<number>, encoding: Option.Option<string>, version: string): string => {
  const hasPrefType = Array.some(types, type => String.toLowerCase(type) === 'pref');
  // Only an in-range rank is written: decoding already enforces 1-100, and this keeps a hand-built document from emitting an invalid PREF.
  const rank = pref.pipe(Option.filter(value => Num.between({ minimum: 1, maximum: 100 })(value)));
  const effectiveTypes =
    version === '4.0'
      ? Array.filter(types, type => String.toLowerCase(type) !== 'pref')
      : hasPrefType || Option.isNone(rank)
        ? types
        : [...types, 'pref'];
  const typeParam = effectiveTypes.length === 0 ? '' : `;TYPE=${Array.join(Array.map(effectiveTypes, quoteParam), ',')}`;
  const prefParam =
    version === '4.0'
      ? Option.match(Option.isSome(rank) ? rank : hasPrefType ? Option.some(1) : Option.none(), {
          onNone: () => '',
          onSome: value => `;PREF=${value}`,
        })
      : '';
  const encodingParam = Option.match(encoding, { onNone: () => '', onSome: value => `;ENCODING=${quoteParam(value)}` });
  return `${typeParam}${prefParam}${encodingParam}`;
});

// UTF-8 octet length of one code point, so folding counts bytes rather than UTF-16 units.
const utf8Length = (char: string): number => {
  const codePoint = Option.getOrElse(String.codePointAt(char, 0), () => 0);
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x8_00) return 2;
  if (codePoint < 0x1_00_00) return 3;
  return 4;
};

/**
 * @description Folds a logical line at 75 octets, the RFC 6350 limit, by inserting CRLF + one space between characters.
 */
export const foldLine = (line: string): string => {
  let folded = '';
  let current = '';
  let octets = 0;
  for (const char of line) {
    const size = utf8Length(char);
    if (octets + size > 75) {
      // Never end a physical line inside a quoted-printable `=XX` escape (a trailing `=` would read as a soft break on decode): fold before it.
      let carry = '';
      let base = current;
      if (/=[0-9A-Fa-f]$/.test(current)) {
        carry = String.slice(-2)(current);
        base = String.slice(0, -2)(current);
      } else if (String.endsWith('=')(current)) {
        carry = '=';
        base = String.slice(0, -1)(current);
      }
      if (base === '') {
        folded += `${current}\r\n `;
        current = '';
        octets = 1;
      } else {
        folded += `${base}\r\n `;
        current = carry;
        octets = 1 + carry.length;
      }
    }
    current += char;
    octets += size;
  }
  return folded + current;
};

/**
 * @description Folds every line and joins them with CRLF, ending the document with a final CRLF.
 */
export const foldLines = (lines: ReadonlyArray<string>): string => `${Array.join(Array.map(lines, foldLine), '\r\n')}\r\n`;
