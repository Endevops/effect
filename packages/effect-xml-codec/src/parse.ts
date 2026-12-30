import * as Effect from 'effect/Effect';
import * as Function from 'effect/Function';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Record from 'effect/Record';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

import type { NameMode } from './conventions.ts';
import type { XmlVersion } from './naming.ts';
import type { XmlValue } from './xml-value.ts';

import { ATTRIBUTE_PREFIX, firstForbiddenCharacter, isPermittedXmlCodePoint, resolveNameSync, TEXT_KEY, XML_NAMESPACE_URI } from './conventions.ts';
import { capParseErrorInput, XmlParseError } from './errors.ts';
import { isXmlArray } from './xml-value.ts';

const isXmlParseError = /*@__PURE__*/ Schema.is(XmlParseError);

/**
 * @description The five entities XML predefines. These are the only named references the strict decoder expands: an HTML name such as `&eacute;` is
 * well-formed XML that no parser will resolve without a DTD, and this parser does not read DTD entities, so the name is refused instead of passed
 * through as literal text. A `Map`, so a name spelled `toString` or `__proto__` misses like any other unknown name instead of reading through
 * `Object.prototype`.
 */
const PREDEFINED_ENTITIES: ReadonlyMap<string, string> = /*@__PURE__*/ new Map([
  ['amp', '&'],
  ['apos', "'"],
  ['gt', '>'],
  ['lt', '<'],
  ['quot', '"'],
]);

/**
 * @description A decimal character reference's digits, and nothing else. `parseInt` alone would accept a leading space or sign and stop at trailing
 * garbage, which is how `&# 41;` and `&#41zz;` used to decode: the strict decoder validates every digit before it parses any.
 */
const DECIMAL_DIGITS = /^[0-9]+$/;
const HEX_DIGITS = /^[0-9A-Fa-f]+$/;

/**
 * @description The two quotes a DOCTYPE literal may use. A set, so the declaration scan asks one membership question rather than comparing twice.
 */
const DOCTYPE_QUOTES: ReadonlySet<string> = /*@__PURE__*/ new Set(['"', "'"]);

/**
 * @description A parsed document: the root element's name, and its content as an {@link XmlValue}.
 */
export interface XmlDocument {
  /**
   * @description The root element's name as it appeared in the source, after name resolution.
   */
  readonly name: string;

  /**
   * @description The root element's content. The root's own name is not part of it, the same way a schema's encoded form does not carry a name for
   * the value it describes.
   */
  readonly value: XmlValue;
}

/**
 * @description Options for {@link parseXml} and {@link parseXmlDocument}.
 */
export interface XmlParseOptions {
  /**
   * @description Keep the whitespace at the edges of every text run.
   *
   * @default false\
   * which trims it. Trimming makes a pretty-printed document
   * read as the same value as an unindented one, because the indentation around a child element and around a closing tag lands at the edges of its
   * parent's text. Whitespace _inside_ a run is content and is never touched either way, so `'one two'` and a paragraph with a newline in the middle
   * of it survive. Set it to `true` to keep leading and trailing spaces in text exactly as written, at the cost of a document that was laid out on
   * several lines no longer reading the same as one that was not.
   */
  readonly preserveWhitespace?: boolean | undefined;

  /**
   * @description How deep to nest before giving up. Guards against a document crafted to exhaust the stack.
   *
   * @default 256
   */
  readonly maxDepth?: number | undefined;

  /**
   * @description What to do with an element or attribute name that is not a legal XML name.
   *
   * @default 'repair'\
   * the same default {@link renderXml} uses, so a name that renders and a name that parses come out the same.
   */
  readonly name?: NameMode | undefined;

  /**
   * @description XML version to validate names against, and whose character rules apply. This decides which codepoints a character reference may
   * name: under `'1.0'` a reference to a C0 control other than tab, newline and carriage return fails, while under `'1.1'` it is legal (the
   * restricted characters still may not appear literally). It also decides which literal characters a document may hold: under `'1.1'` a literal
   * U+0085 or U+2028 reads as a newline, as XML 1.1 section 2.11 requires.
   *
   * The option wins over the document. An XML declaration's version is validated (an unknown one fails the parse), but it does not change which
   * version applies: a document declaring 1.1 still parses as 1.0 unless this option says otherwise, and one declaring 1.0 parses as 1.1 when it
   * does.
   *
   * @default '1.0'
   */
  readonly xmlVersion?: XmlVersion | undefined;

  /**
   * @description Refuse a DOCTYPE declaration instead of skipping it. Set it for a caller that accepts no DTD at all: a bare DOCTYPE, which the
   * parser otherwise skips unread (entities it declares are never expanded, so a reference to one fails as an unknown entity), is then a parse
   * failure. A DOCTYPE after the root element is refused either way, because a document has one prolog.
   *
   * @default false
   */
  readonly rejectDoctype?: boolean | undefined;

  /**
   * @description Check namespace prefixes against the declarations in scope, and refuse two attributes with the same expanded name. An element or
   * attribute prefix with no declaration in scope is a parse failure, the `xml` prefix being predefined, and two attributes that resolve to the same
   * namespace URI and local name are a well-formedness error however they are spelled.
   *
   * @default true\
   * Set it to `false` for the older lenient reading: prefixes are kept as plain name characters and never checked against any declaration.
   */
  readonly strict?: boolean | undefined;
}

/**
 * @description Parses an XML document into its root element's content.\
 * The walk itself is synchronous, but it reports a malformed document by failing with an {@link XmlParseError} rather than by throwing, so the failure lands in the effect's error channel where `catchTag`, `retry` and a fallback can all
 * see it. A failed parse is an expected outcome of reading untrusted text, and those combinators key off it, so only a defect would hide it.
 * The span is the boundary a performance trace hangs off: it carries the document's length, which is the size that drives the parser's cost, so a
 * slow parse in a profile can be attributed to the input that produced it. A caller that wants the value outside an `Effect` uses
 * {@link parseXmlDocument}, which runs the same walk synchronously and throws instead. The walk is plain recursive descent rather than a chain of
 * `yield*`es. Publicly `parseXml` is still an `Effect`: it suspends the walk so it runs lazily under the span, and folds the failure the walk throws
 * into the typed error channel, but inside a document there is no effect boundary per tag, attribute or text run. A 500-row report is thousands of
 * those, and one fiber step per construct dominated the `parse 500 rows` benchmark. The typed failure survives: the walk throws an
 * {@link XmlParseError} and `parseXml` catches it into `Effect.fail`.
 *
 * @param text - The document to read.
 * @param options - Whitespace, depth and name-handling settings.
 *
 * @returns An effect producing the root element's content as an {@link XmlValue}.
 */
export const parseXml: {
  (text: string, options?: XmlParseOptions): Effect.Effect<XmlValue, XmlParseError>;
  (options?: XmlParseOptions): (text: string) => Effect.Effect<XmlValue, XmlParseError>;
} = /*@__PURE__*/ Function.dual(
  // A string in the first position is the document, never an options object.
  args => typeof args[0] === 'string',
  (text: string, options: XmlParseOptions = {}): Effect.Effect<XmlValue, XmlParseError> =>
    parseXmlDocumentEffect(text, options).pipe(Effect.map(document => document.value))
);

/**
 * @description Parses an XML document into an effect producing the root element's name and content, the {@link parseXml} walk with the name kept. The
 * codec reads through this so it can check the root element's name and namespace against the schema in strict mode; callers outside the package use
 * {@link parseXml}.
 *
 * @param text - The document to read.
 * @param options - Whitespace, depth, name-handling and kind settings.
 *
 * @returns An effect producing the root element's name and content.
 */
export const parseXmlDocumentEffect: {
  (text: string, options?: XmlParseOptions): Effect.Effect<ParsedXmlDocument, XmlParseError>;
  (options?: XmlParseOptions): (text: string) => Effect.Effect<ParsedXmlDocument, XmlParseError>;
} = /*@__PURE__*/ Function.dual(
  // A string in the first position is the document, never an options object.
  args => typeof args[0] === 'string',
  (text: string, options: XmlParseOptions = {}): Effect.Effect<ParsedXmlDocument, XmlParseError> =>
    Effect.suspend(() => Effect.fromResult(parseDocumentResult(text, options))).pipe(
      Effect.withSpan('XmlCodec.parseXml', { attributes: { 'xml.length': text.length } })
    )
);

/**
 * @description A parsed document with the written name of every record-valued element kept alongside its value, keyed by the value object itself.
 * Repeated elements group by expanded name under the first spelling, so a later member's own spelling (and the prefix it bound) is otherwise lost;
 * the codec reads it back from here to strict-check each member against its own declarations.
 */
export interface ParsedXmlDocument extends XmlDocument {
  readonly writtenNames: WeakMap<object, string>;
}

/**
 * @description Parses an XML document, keeping the root element's name. This is the synchronous form of {@link parseXml}: it runs the same walk and
 * throws the {@link XmlParseError} the effect would have failed with, for a caller that is not already in an `Effect`.
 *
 * @deprecated
 *
 * @param text - The document to read.
 * @param options - Whitespace, depth and name-handling settings.
 *
 * @returns The root element's name and content.
 *
 * @throws {XmlParseError} When the document is not well-formed.
 */
export const parseXmlDocument: {
  (text: string, options?: XmlParseOptions): XmlDocument;
  (options?: XmlParseOptions): (text: string) => XmlDocument;
} = /*@__PURE__*/ Function.dual(
  // A string in the first position is the document, never an options object.
  args => typeof args[0] === 'string',
  (text: string, options: XmlParseOptions = {}): XmlDocument => {
    const document = parseDocument(text, options);
    return { name: document.name, value: document.value };
  }
);

/**
 * @description Options every parse call needs, with the defaults already applied.
 */
interface ResolvedOptions {
  readonly preserveWhitespace: boolean;
  readonly maxDepth: number;
  readonly name: NameMode;
  readonly xmlVersion: XmlVersion;
  readonly rejectDoctype: boolean;
  readonly strict: boolean;
}

/**
 * @description The parse options with every default applied, built once per document.
 */
const resolveOptions = (options: XmlParseOptions): ResolvedOptions => ({
  preserveWhitespace: options.preserveWhitespace ?? false,
  maxDepth: options.maxDepth ?? 256,
  name: options.name ?? 'repair',
  xmlVersion: options.xmlVersion ?? '1.0',
  rejectDoctype: options.rejectDoctype ?? false,
  strict: options.strict ?? true,
});

/**
 * @description Whether a character is XML whitespace. XML defines exactly four, and they are the only ones a parser may treat as insignificant.
 *
 * @param code - A UTF-16 code unit.
 *
 * @returns Whether the character is XML whitespace.
 */
const isWhitespace = (code: number): boolean => code === 32 || code === 10 || code === 9 || code === 13;

/**
 * @description `<`
 */
const LT = 60;
/**
 * @description `>`
 */
const GT = 62;
/**
 * @description `/`
 */
const SLASH = 47;
/**
 * @description `=`
 */
const EQUALS = 61;
/**
 * @description `?`
 */
const QUESTION = 63;
/**
 * @description `!`
 */
const EXCLAMATION = 33;

/**
 * @description One element as the parser saw it: the name it was written under, and the value it holds. Carrying the name alongside the value lets
 * the parent file it correctly, because the value alone cannot say: a text-only element reduces to a bare string.
 */
interface Element {
  readonly name: string;
  readonly value: XmlValue;

  /**
   * @description The element's expanded name, namespace URI and local name joined by a NUL, resolved against the declarations in scope at the
   * element. Repeated elements group by this, so two spellings of one expanded name stay one run in document order.
   */
  readonly expanded: string;
}

/**
 * @description One attribute as the parser saw it, kept only in strict mode so a namespace failure can point at the attribute it names.
 */
interface ParsedAttribute {
  readonly name: string;
  readonly position: number;
}

/**
 * @description What a start tag yielded: the record its attributes went into, which becomes the element's value, and whether the tag closed itself.
 */
interface StartTag {
  readonly record: globalThis.Record<string, XmlValue>;
  readonly selfClosing: boolean;

  /**
   * @description The namespace declarations the tag carried, as prefix and URI pairs (`''` for the default namespace), in strict mode only.
   */
  readonly declarations: ReadonlyArray<readonly [string, string]>;

  /**
   * @description The attributes the tag carried with their positions, in strict mode only.
   */
  readonly attributes: ReadonlyArray<ParsedAttribute>;

  /**
   * @description Whether the tag carried any attribute. Counted as they are read rather than asked of the record afterwards, which would mean a key
   * array per element.
   */
  readonly hasAttributes: boolean;
}

/**
 * @description An element's body as the parser read it: the character data it accumulated, and whether any child element went into the record.
 */
interface Content {
  /**
   * @description Every text run in the body, concatenated in the order they appeared.
   */
  readonly text: string;

  /**
   * @description Whether the body held at least one child element. Counted rather than asked of the record afterwards, because a child whose fields
   * are all absent leaves no trace of itself in the record and must still keep its element from being written self-closing.
   */
  readonly hasChildren: boolean;
}

/**
 * @description Parses a whole document: a prolog, exactly one root element, and nothing but whitespace after it. The walk is synchronous and reports
 * a malformed document by throwing an {@link XmlParseError}; {@link parseXml} folds that into the effect's typed error channel.
 *
 * @param text - The document to read.
 * @param options - Whitespace, depth and name-handling settings.
 *
 * @returns The root element's name and content.
 *
 * @throws {XmlParseError} When the document is not well-formed.
 */
const assertNoForbiddenCharacters = (text: string, xmlVersion: XmlVersion): void => {
  const found = Option.getOrNull(firstForbiddenCharacter(text, xmlVersion));
  if (found !== null) {
    throw XmlParseError.make({
      message: `Forbidden character U+${String.toUpperCase(found.code.toString(16))} in document`,
      position: found.index,
      input: capParseErrorInput(text),
    });
  }
};

/**
 * @description Line-end handling, before anything is read: carriage returns normalize in both versions, and XML 1.1 (section 2.11) also normalizes a
 * literal NEL or LINE SEPARATOR to a newline. A reference to either character is spelled in ASCII, so it is untouched here and still reads as the
 * character itself: that asymmetry is what lets a 1.1 document carry one at all.
 *
 * @param rawText - The document as written.
 * @param xmlVersion - The version whose line-end rules apply.
 *
 * @returns The document with its line ends normalized, one character for one so positions still point into the source.
 */
const normalizeLineEndings = (rawText: string, xmlVersion: XmlVersion): string => {
  const carriageNormalized = String.replaceAll(/\r\n?/g, '\n')(rawText);
  return xmlVersion === '1.1' ? String.replaceAll(/[\u0085\u2028]/g, '\n')(carriageNormalized) : carriageNormalized;
};

const parseDocument = (rawText: string, options: XmlParseOptions): ParsedXmlDocument => {
  const resolved = resolveOptions(options);
  const text = normalizeLineEndings(rawText, resolved.xmlVersion);
  assertNoForbiddenCharacters(text, resolved.xmlVersion);
  // Every failure raised below carries this capped copy, computed once, rather than the whole document.
  const errorInput = capParseErrorInput(text);

  let at = 0;

  // Written name of every record-valued element, by its value object. Only
  // the codec's per-member strict check reads this.
  const writtenNames = new WeakMap<object, string>();

  /**
   * @description The options every name is resolved with, built once. They cannot change during a parse, and building them per name would allocate
   * one object per element and per attribute in the document.
   */
  const nameOptions = { mode: resolved.name, xmlVersion: resolved.xmlVersion };

  /**
   * @description Names already resolved by this parse. A document repeats names (every one of five hundred rows has a `sku`), and a validator that
   * ran per occurrence would pay for the same answer five hundred times.
   */
  const nameCache = new Map<string, string>();

  /**
   * @description Resolves a raw name that was not in the cache, reworded so the failure names the position in the document and whether the name
   * belonged to an element or an attribute, which a generic name resolver cannot know. Only reached on a first sighting of a name;
   * {@link readResolvedName} answers the repeats from the cache without a call.
   */
  const resolveUncached = (raw: string, what: string, position: number): string => {
    let name: string;
    try {
      name = resolveNameSync(raw, nameOptions);
    } catch (failure) {
      const reason = Predicate.isError(failure) ? failure.message : globalThis.String(failure);
      throw XmlParseError.make({ message: `${what} "${raw}" is not a legal XML name: ${reason}`, position, input: errorInput });
    }

    nameCache.set(raw, name);
    return name;
  };

  /**
   * @description Reads to the end of a `<!-- -->`, `<? ?>` or `<!DOCTYPE >` construct, and reports the one past its last character.
   */
  const skipUntil = (marker: string, start: number, what: string): number => {
    // oxlint-disable-next-line effecttsgo/prefer-effect-string -- Effect's indexOf takes no position argument; this resume-from-offset scan is the whole point of skipUntil
    const end = text.indexOf(marker, start);
    if (end === -1) throw XmlParseError.make({ message: `Unterminated ${what}`, position: start, input: errorInput });
    return end + marker.length;
  };

  // Quote-aware, because a quoted literal inside the internal subset may itself hold a `[`, a `]` or the `>` that ends the declaration:
  // `<!DOCTYPE r [<!ENTITY x "]>">]>` is one declaration, and counting brackets through the quotes ends it early. Comments are skipped the
  // same way, for the same reason.
  const skipDoctype = (start: number): number => {
    let depth = 0;
    for (let i = start + 9; i < text.length; i++) {
      const char = String.slice(i, i + 1)(text);
      if (DOCTYPE_QUOTES.has(char)) {
        // Jump straight to the closing quote: nothing inside a quoted literal counts, brackets included.
        // oxlint-disable-next-line effecttsgo/prefer-effect-string -- Effect's indexOf takes no position argument; the scan must resume at the cursor
        const close = text.indexOf(char, i + 1);
        if (close === -1) break;
        i = close;
        continue;
      }
      if (String.startsWith('<!--', i)(text)) {
        i = skipUntil('-->', i + 4, 'comment') - 1;
        continue;
      }
      if (char === '[') depth++;
      else if (char === ']') depth--;
      else if (char === '>' && depth <= 0) return i + 1;
    }
    throw XmlParseError.make({ message: 'Unterminated DOCTYPE declaration', position: start, input: errorInput });
  };

  let seenDoctype = false;

  /**
   * @description Consumes an XML declaration at the cursor. Its pseudo-attributes are read one after another, each quoted value consumed whole, so a
   * `version` spelled inside another attribute's value is never mistaken for the version. The version is required and must name 1.0 or 1.1.
   */
  const readXmlDeclaration = (): void => {
    const declarationStart = at;
    const declarationEnd = skipUntil('?>', at + 5, 'XML declaration');
    const failMalformed = (): never => {
      throw XmlParseError.make({ message: 'Malformed XML declaration', position: declarationStart, input: errorInput });
    };
    const pseudoAttribute = /^\s*([A-Za-z]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/;
    let version: string | undefined;
    let rest = String.slice(at + 5, declarationEnd - 2)(text);
    let match = pseudoAttribute.exec(rest);
    while (match !== null) {
      if (match[1] === 'version') version = match[2] ?? match[3];
      rest = String.slice(match[0].length)(rest);
      match = pseudoAttribute.exec(rest);
    }
    if (String.trim(rest) !== '') failMalformed();
    if (version === undefined) {
      throw XmlParseError.make({ message: 'XML declaration is missing its version', position: declarationStart, input: errorInput });
    }
    if (version !== '1.0' && version !== '1.1') {
      throw XmlParseError.make({
        message: `XML declaration names an unknown XML version "${version}"`,
        position: declarationStart,
        input: errorInput,
      });
    }
    at = declarationEnd;
  };

  /**
   * @description The target of the processing instruction at `start`: the name after `<?`, up to the whitespace or `?>` that ends it.
   *
   * @param start - Where the `<?` sits.
   *
   * @returns The target as written.
   */
  const piTarget = (start: number): string => {
    let end = start + 2;
    while (end < text.length) {
      // oxlint-disable-next-line effecttsgo/prefer-effect-string -- per-character loop, Option allocation on the hot path
      const code = text.charCodeAt(end);
      if (isWhitespace(code) || code === QUESTION) break;
      end++;
    }
    return String.slice(start + 2, end)(text);
  };

  /**
   * @description Refuses a processing instruction whose target is the reserved name `xml`, in any letter case.
   *
   * @param start - Where the `<?` sits.
   *
   * @returns Nothing: this always throws.
   */
  const throwReservedPi = (start: number): never => {
    throw XmlParseError.make({
      message: 'Processing instruction target "xml" is reserved and is only allowed as the XML declaration at the start of the document',
      position: start,
      input: errorInput,
    });
  };

  /**
   * @description Consumes the processing instruction at the cursor. The one place an `xml` target may appear is the declaration itself, at the very
   * start of the document and spelled lowercase; anywhere else, and in any other case, the reserved target is refused rather than skipped like an
   * ordinary instruction.
   */
  const readProcessingInstruction = (): void => {
    const target = piTarget(at);
    const afterXml = Option.getOrElse(String.charCodeAt(text, at + 5), () => -1);
    if (target === 'xml' && at === 0 && (isWhitespace(afterXml) || afterXml === QUESTION)) {
      readXmlDeclaration();
      return;
    }
    if (String.toLowerCase(target) === 'xml') throwReservedPi(at);
    at = skipUntil('?>', at + 2, 'processing instruction');
  };

  /**
   * @description Consumes the DOCTYPE at the cursor, refusing it past the root, when `rejectDoctype` was asked for, and a second time.
   *
   * @param afterRoot - Whether the root element has been read.
   */
  const readDoctype = (afterRoot: boolean): void => {
    if (afterRoot) {
      throw XmlParseError.make({ message: 'DOCTYPE declaration is not allowed after the root element', position: at, input: errorInput });
    }
    if (resolved.rejectDoctype) {
      throw XmlParseError.make({ message: 'DOCTYPE declaration is rejected by the rejectDoctype option', position: at, input: errorInput });
    }
    if (seenDoctype) {
      throw XmlParseError.make({ message: 'Duplicate DOCTYPE declaration', position: at, input: errorInput });
    }
    seenDoctype = true;
    at = skipDoctype(at);
  };

  /**
   * @description Consumes whitespace, comments, processing instructions and, in the prolog only, one DOCTYPE, leaving the cursor on the first
   * character that is none of them, or at the end of the document. An XML declaration is checked as it is consumed, and an `xml` instruction anywhere
   * else is refused as reserved (see {@link readProcessingInstruction}).
   *
   * @param afterRoot - Whether the root element has been read. A DOCTYPE is prolog markup, so past the root it is refused instead of skipped.
   */
  const skipMisc = (afterRoot: boolean): void => {
    for (;;) {
      skipSpaces();

      if (at >= text.length) {
        return; // whitespace ran to the end of the document: consumed, and that is the end
      }

      if (Option.getOrElse(String.charCodeAt(text, at), () => -1) !== LT) {
        return; // real content: leave the cursor on it for the caller
      }

      if (String.startsWith('<!--', at)(text)) {
        at = skipUntil('-->', at + 4, 'comment');
      } else if (String.startsWith('<?', at)(text)) {
        readProcessingInstruction();
      } else if (String.startsWith('<!DOCTYPE', at)(text)) {
        readDoctype(afterRoot);
      } else {
        return; // the start of the root element, or of a closing tag
      }
    }
  };

  /**
   * @description Reads a name up to the character that ends it, advancing the cursor past it.
   */
  const readName = (what: string): string => {
    const start = at;
    while (at < text.length) {
      // oxlint-disable-next-line effecttsgo/prefer-effect-string -- per-character loop, Option allocation on the hot path
      const char = text.charCodeAt(at);
      // Whitespace, `/`, `=` and `>` all end a name. Stopping on `/` and `>` lets `<a/>` and `<a>` share one loop.
      if (isWhitespace(char) || char === SLASH || char === EQUALS || char === GT) {
        break;
      }
      at++;
    }
    if (at === start) {
      throw XmlParseError.make({ message: `Expected a ${what}`, position: start, input: errorInput });
    }
    return String.slice(start, at)(text);
  };

  /**
   * @description Reads a name and resolves it, in one frame. The parser resolves a name per element and per attribute, and a document repeats its
   * names, so the cached answer is the common path and merging the read with the lookup keeps a second call and its argument setup off it.
   *
   * @param what - What the name belongs to, for the `Expected a …` failure {@link readName} raises.
   * @param label - The capitalised construct the name belongs to, for the illegal-name failure.
   *
   * @returns The resolved name. A name that throws is not stored in the cache, so the failure is rebuilt at the position each occurrence was seen.
   */
  const readResolvedName = (what: string, label: string): string => {
    const start = at;
    const raw = readName(what);
    const cached = nameCache.get(raw);
    return cached === undefined ? resolveUncached(raw, label, start) : cached;
  };

  const skipSpaces = (): void => {
    // oxlint-disable-next-line effecttsgo/prefer-effect-string -- per-character loop, Option allocation on the hot path
    while (at < text.length && isWhitespace(text.charCodeAt(at))) at++;
  };

  const normalizeAttributeWhitespace = (raw: string): string => {
    const reference = /&(?:#\d+|#[xX][0-9A-Fa-f]+|[A-Za-z_][\w.:-]*);/g;
    let out = '';
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = reference.exec(raw)) !== null) {
      out += String.replaceAll(/[\t\n]/g, ' ')(String.slice(last, match.index)(raw)) + match[0];
      last = match.index + match[0].length;
    }
    return out + String.replaceAll(/[\t\n]/g, ' ')(String.slice(last)(raw));
  };

  const readAttributeValue = (name: string, nameStart: number): string => {
    const quote = text[at];
    // `indexOf` below is only reached once `quote` is known to be a real quote,
    // which the guard establishes; the `?? ''` is unreachable and exists only to
    // keep the type of the index lookup a `string`.
    if (quote !== '"' && quote !== "'") {
      throw XmlParseError.make({ message: `Attribute "${name}" has no quoted value`, position: nameStart, input: errorInput });
    }

    at++;

    // oxlint-disable-next-line effecttsgo/prefer-effect-string -- Effect's indexOf takes no position argument; the scan must resume after the opening quote
    const end = text.indexOf(quote ?? '', at);
    // A raw quote cannot appear inside a quoted value (it would have to be written `&quot;`), so the next quote of the same kind always closes it.
    if (end === -1) {
      throw XmlParseError.make({ message: `Unterminated value for attribute "${name}"`, position: at, input: errorInput });
    }

    const valueStart = at;
    const raw = String.slice(at, end)(text);
    at = end + 1;

    // Normalization replaces characters one for one, so positions in the normalized value are positions in the document.
    return decodeEntities(normalizeAttributeWhitespace(raw), resolved.xmlVersion, valueStart, errorInput);
  };

  /**
   * @description Reads one attribute off a start tag into the element's record, noting it and any declaration it carries for the strict namespace
   * check the completed tag then runs.
   */
  const readAttribute = (
    record: Record<string, XmlValue>,
    declarations: Array<readonly [string, string]>,
    attributes: Array<ParsedAttribute>
  ): void => {
    const nameStart = at;
    const name = readResolvedName('attribute name', 'Attribute');
    skipSpaces();
    if (Option.getOrElse(String.charCodeAt(text, at), () => -1) !== EQUALS)
      throw XmlParseError.make({ message: `Attribute "${name}" has no "="`, position: at, input: errorInput });
    at++;
    skipSpaces();
    if (Record.has(record, ATTRIBUTE_PREFIX + name)) {
      throw XmlParseError.make({ message: `Duplicate attribute "${name}"`, position: nameStart, input: errorInput });
    }
    const value = readAttributeValue(name, nameStart);
    record[ATTRIBUTE_PREFIX + name] = value;
    if (name === 'xmlns') declarations.push(['', value]);
    else if (String.startsWith('xmlns:')(name)) declarations.push([String.slice('xmlns:'.length)(name), value]);
    if (resolved.strict) attributes.push({ name, position: nameStart });
  };

  const readStartTag = (): StartTag => {
    // Built as the record the element will end up holding rather than as a
    // separate set of attributes, so that folding the text and the children into
    // it later costs no copy. One object per element instead of two. The record
    // has no prototype, because an element name can be `__proto__` or
    // `constructor`: on a plain object those names read through inherited
    // members and `__proto__` assignment rewrites the prototype instead of
    // storing the child.
    const record: globalThis.Record<string, XmlValue> = Object.create(null);
    // Declarations are always kept, because grouping repeated elements by
    // expanded name needs the scope in either mode; the attribute list the
    // strict check reads is the part only the strict walk pays for.
    const declarations: Array<readonly [string, string]> = [];
    const attributes: Array<ParsedAttribute> = [];
    let hasAttributes = false;
    for (;;) {
      skipSpaces();
      if (at >= text.length) throw XmlParseError.make({ message: 'Unterminated start tag', position: at, input: errorInput });
      if (Option.getOrElse(String.charCodeAt(text, at), () => -1) === GT) {
        at++;
        return { record, selfClosing: false, hasAttributes, declarations, attributes };
      }
      if (Option.getOrElse(String.charCodeAt(text, at), () => -1) === SLASH && text[at + 1] === '>') {
        at += 2;
        return { record, selfClosing: true, hasAttributes, declarations, attributes };
      }
      readAttribute(record, declarations, attributes);
      hasAttributes = true;
    }
  };

  /**
   * @description The prefix and local name of a written name, split at its first colon.
   */
  const splitName = (name: string): { readonly prefix: string | undefined; readonly local: string } => {
    const colon = Option.getOrElse(String.indexOf(':')(name), () => -1);
    return colon === -1 ? { prefix: undefined, local: name } : { prefix: String.slice(0, colon)(name), local: String.slice(colon + 1)(name) };
  };

  /**
   * @description Refuses a written name whose prefix no declaration in scope binds, in strict mode. The `xmlns` prefix is reserved for declarations
   * and never usable as a name prefix, and a prefix bound to the empty string binds nothing.
   */
  const checkNamePrefix = (name: string, kind: string, scope: Record<string, string | undefined>, position: number): void => {
    const { prefix } = splitName(name);
    if (prefix === undefined) return;
    if (prefix === 'xmlns' || scope[prefix] === undefined || scope[prefix] === '') {
      throw XmlParseError.make({ message: `Undeclared namespace prefix "${prefix}" for ${kind} "${name}"`, position, input: errorInput });
    }
  };

  /**
   * @description Refuses, in strict mode, an element or attribute name written with a prefix no in-scope declaration binds, and two attributes on one
   * tag that resolve to the same expanded name. The check runs after the whole start tag is read, because a declaration on the tag applies to every
   * name written on it whatever order they appear in.
   */
  const checkNamespaceUse = (
    elementName: string,
    elementPosition: number,
    attributes: ReadonlyArray<ParsedAttribute>,
    scope: Record<string, string | undefined>
  ): void => {
    checkNamePrefix(elementName, 'element', scope, elementPosition);
    const expanded = new Set<string>();
    for (const attribute of attributes) {
      if (attribute.name === 'xmlns' || String.startsWith('xmlns:')(attribute.name)) continue;
      checkNamePrefix(attribute.name, 'attribute', scope, attribute.position);
      const { prefix, local } = splitName(attribute.name);
      // An unprefixed attribute is in no namespace, whatever the default namespace is.
      const uri = prefix === undefined ? '' : (scope[prefix] ?? '');
      const key = `${uri}\u0000${local}`;
      if (expanded.has(key)) {
        throw XmlParseError.make({
          message: `Duplicate attribute "${attribute.name}": expanded name "${uri}" "${local}" is already present on the element`,
          position: attribute.position,
          input: errorInput,
        });
      }
      expanded.add(key);
    }
  };

  const readElement = (depth: number, scope: Record<string, string | undefined>): Element => {
    if (depth > resolved.maxDepth)
      throw XmlParseError.make({ message: `Element nesting exceeded maxDepth (${resolved.maxDepth})`, position: at, input: errorInput });
    if (Option.getOrElse(String.charCodeAt(text, at), () => -1) !== LT)
      throw XmlParseError.make({ message: 'Expected an element', position: at, input: errorInput });
    const elementPosition = at;
    at++;

    const name = readResolvedName('element name', 'Element');
    const { record, selfClosing, hasAttributes, declarations, attributes } = readStartTag();

    // The element's own declarations are in scope for its own name and its
    // attributes, and for everything inside it. An element that declares
    // nothing reuses the enclosing scope rather than copying it. Scopes
    // have no prototype, so a prefix the document never declared reads
    // `undefined` rather than an inherited member.
    let innerScope: Record<string, string | undefined> = scope;
    if (declarations.length > 0) {
      innerScope = Object.assign(Object.create(null), scope);
      for (const [prefix, uri] of declarations) innerScope[prefix] = uri;
    }
    if (resolved.strict) checkNamespaceUse(name, elementPosition + 1, attributes, innerScope);

    return closeElement(name, record, hasAttributes, selfClosing, depth, innerScope, expandedNameOf(name, innerScope));
  };

  /**
   * @description An element's expanded name: its namespace URI resolved against the scope its own declarations make, and its local name.
   */
  const expandedNameOf = (name: string, scope: Record<string, string | undefined>): string => {
    const { prefix, local } = splitName(name);
    const uri = prefix === undefined ? (scope[''] ?? '') : (scope[prefix] ?? '');
    return `${uri}\u0000${local}`;
  };

  /**
   * @description Finishes an element whose start tag is read: a self-closing tag finishes empty, any other folds its body in first.
   */
  const closeElement = (
    name: string,
    record: globalThis.Record<string, XmlValue>,
    hasAttributes: boolean,
    selfClosing: boolean,
    depth: number,
    scope: Record<string, string | undefined>,
    expanded: string
  ): Element => {
    // The parser folds character data and child elements into the record the
    // start tag produced, as it goes rather than in passes, because the order
    // they appear in is the only order available: attributes always come first on
    // the tag, but text and children interleave freely.
    const content = selfClosing ? undefined : readContent(name, record, depth, scope);
    const value = finishElement(record, hasAttributes, content?.text ?? '', content?.hasChildren ?? false);
    if (Predicate.isObject(value)) writtenNames.set(value, name);
    return { name, value, expanded };
  };

  /**
   * @description Reads an element's body up to and including its closing tag, folding what it finds into the record the start tag produced. Returns
   * when the closing tag has been consumed; failing on it is {@link readClosingTag}'s job, so that a mismatched or unclosed tag is reported the same
   * way wherever it was found. The construct at the cursor is recognised inline rather than through a helper, because this loop runs once per
   * construct in the whole document and a call per construct dominated a document of any size. Running out of document and a declaration, which is
   * markup the parser does not accept inside an element, are refused here; the rest dispatches on the character after `<`: `/` closes, `?` is an
   * instruction, `!` opens a comment or a CDATA section and is refused otherwise, and anything else starts a child.
   *
   * @param name - The name the start tag gave the element, which its closing tag has to match.
   * @param record - The record to fold the children into.
   * @param depth - The depth the element sits at; its children are one deeper.
   *
   * @returns The body as character data, and whether it held any child element.
   */
  const readContent = (
    name: string,
    record: globalThis.Record<string, XmlValue>,
    depth: number,
    scope: Record<string, string | undefined>
  ): Content => {
    let childText = '';
    let hasChildren = false;
    // Expanded name to the written name its run is filed under, for this
    // element's children only.
    const groups = new Map<string, string>();

    for (;;) {
      if (at >= text.length) {
        throw XmlParseError.make({ message: `Unclosed element <${name}>`, position: at, input: errorInput });
      }
      // oxlint-disable-next-line effecttsgo/prefer-effect-string -- per-construct dispatch in the body loop, Option allocation on the hot path
      if (text.charCodeAt(at) !== LT) {
        childText += readTextRun();
        continue;
      }
      const second = Option.getOrElse(String.charCodeAt(text, at + 1), () => -1);
      if (second === SLASH) {
        readClosingTag(name);
        return { text: childText, hasChildren };
      }
      if (second === QUESTION) {
        readProcessingInstruction();
        continue;
      }
      if (second === EXCLAMATION) {
        const cdata = readExclamation();
        if (Option.isSome(cdata)) childText += cdata.value;
        continue;
      }
      hasChildren = true;
      addChild(record, readElement(depth + 1, scope), groups);
    }
  };

  /**
   * @description Consumes a construct that starts `<!` inside an element's body: a comment, which is skipped, or a CDATA section, whose contents are
   * returned as character data. Any other declaration is refused, because markup the parser does not accept inside an element is exactly what a bare
   * `<!` is.
   *
   * @returns The CDATA section's contents, or `Option.none()` for a comment.
   */
  const readExclamation = (): Option.Option<string> => {
    if (String.startsWith('<!--', at)(text)) {
      at = skipUntil('-->', at + 4, 'comment');
      return Option.none();
    }
    if (String.startsWith('<![CDATA[', at)(text)) {
      return Option.some(readCdata());
    }
    throw XmlParseError.make({ message: 'A declaration is not allowed inside an element', position: at, input: errorInput });
  };

  /**
   * @description Consumes a `</name>`, checking as it goes that it is the tag that closes this element and that it is well-formed.
   *
   * @param name - The name the start tag gave the element, which the closing tag has to match.
   */
  const readClosingTag = (name: string): void => {
    const closeStart = at;
    at += 2;
    const closingRaw = readName('element name');
    const closing = nameCache.get(closingRaw) ?? resolveUncached(closingRaw, 'Element', closeStart);
    if (closing !== name) {
      throw XmlParseError.make({ message: `Closing tag </${closingRaw}> does not match <${name}>`, position: closeStart, input: errorInput });
    }
    skipSpaces();
    if (Option.getOrElse(String.charCodeAt(text, at), () => -1) !== GT) {
      throw XmlParseError.make({ message: `Malformed closing tag </${closing}>`, position: at, input: errorInput });
    }
    at++;
  };

  /**
   * @description Reads the run of character data up to the next `<`, or to the end of the document.
   *
   * @returns The run, with its character references expanded.
   */
  const readTextRun = (): string => {
    // oxlint-disable-next-line effecttsgo/prefer-effect-string -- Effect's indexOf takes no position argument; the scan must resume at the cursor
    const next = text.indexOf('<', at);
    const end = next === -1 ? text.length : next;
    const run = decodeEntities(String.slice(at, end)(text), resolved.xmlVersion, at, errorInput);
    at = end;
    return run;
  };

  /**
   * @description Reads a `<![CDATA[…]]>` section. CDATA is character data, and character data is what it holds, so it joins the element's text as it
   * stands. The entities in it are literal text and must not be expanded.
   *
   * @returns The section's contents.
   */
  const readCdata = (): string => {
    // oxlint-disable-next-line effecttsgo/prefer-effect-string -- Effect's indexOf takes no position argument; the scan must resume past `<![CDATA[`
    const end = text.indexOf(']]>', at + 9);
    if (end === -1) throw XmlParseError.make({ message: 'Unterminated CDATA section', position: at, input: errorInput });
    const data = String.slice(at + 9, end)(text);
    at = end + 3;
    return data;
  };

  /**
   * @description Adds a child to its parent's record. Two children under one expanded name make an array, and the first one does not: a schema can
   * tell a repeated field from a single one by the shape, and an array of one is not what a single value encodes to. Children are grouped by expanded
   * name, so two spellings bound to one URI (`a:item`, `b:item`) form one run under the first spelling, in document order; a written name already
   * taken by a different expanded name (the same spelling redeclared to another URI) appends to that name's run and leaves any strict refusal to the
   * check that resolves the name.
   *
   * @param record - The parent's record, added to in place.
   * @param child - The child element as it was read.
   * @param groups - Expanded names already filed under this parent, to their written names.
   */
  const addChild = (record: globalThis.Record<string, XmlValue>, child: Element, groups: Map<string, string>): void => {
    const grouped = groups.get(child.expanded);
    if (grouped !== undefined) {
      appendChild(record, grouped, child.value);
      return;
    }
    if (Record.has(record, child.name)) {
      appendChild(record, child.name, child.value);
      return;
    }
    record[child.name] = child.value;
    groups.set(child.expanded, child.name);
  };

  /**
   * @description Appends a value to the run under one written name: the first stays bare, the second makes the array.
   */
  const appendChild = (record: globalThis.Record<string, XmlValue>, key: string, value: XmlValue): void => {
    const existing = record[key];
    if (existing !== undefined && isXmlArray(existing)) record[key] = [...existing, value];
    else record[key] = [existing, value];
  };

  /**
   * @description Decides what an element with the given attributes, text and children reduces to.
   */
  const finishElement = (record: globalThis.Record<string, XmlValue>, hasAttributes: boolean, text: string, hasChildren: boolean): XmlValue => {
    // Whitespace at the edges of a text run is dropped unless the caller asked to
    // keep it. Trimming here makes a pretty-printed document round trip: the
    // indentation a renderer puts around a child element and around a closing tag
    // lands at the edges of its parent's text, and trimming removes exactly that
    // and nothing else. Whitespace *inside* the run (between two words, or a
    // newline in the middle of a paragraph) is content and stays.
    const content = resolved.preserveWhitespace ? text : String.trim(text);

    if (!hasAttributes && !hasChildren) {
      // A leaf is character data on its own. Returning the string rather than a `{ '#text': … }` record lets
      // `Schema.Struct({ name: Schema.String })` round-trip.
      return content;
    }

    // Folded in place: the record is the one the start tag built and that the children were added to, so there is
    // nothing left to copy.
    if (content !== '') record[TEXT_KEY] = content;
    return record;
  };

  skipMisc(false);
  if (at >= text.length || Option.getOrElse(String.charCodeAt(text, at), () => -1) !== LT) {
    throw XmlParseError.make({ message: 'Document has no root element', position: at, input: errorInput });
  }

  // The `xml` prefix is bound in every document without a declaration, and the
  // scope has no prototype so an undeclared prefix never reads an inherited member.
  const root = readElement(0, Object.assign(Object.create(null), { xml: XML_NAMESPACE_URI }));

  skipMisc(true);
  if (at < text.length) {
    throw XmlParseError.make({ message: 'Unexpected content after the root element', position: at, input: errorInput });
  }

  return { name: root.name, value: root.value, writtenNames };
};

/**
 * @description Runs the synchronous walk and folds the one failure it reports into a {@link Result}, which {@link parseXml} turns back into an
 * `Effect`. Kept separate so the walk itself can throw without the public API ever throwing.
 *
 * @param text - The document to read.
 * @param options - The options as the caller wrote them.
 *
 * @returns The document, or the failure to report.
 */
const parseDocumentResult = (text: string, options: XmlParseOptions): Result.Result<ParsedXmlDocument, XmlParseError> => {
  try {
    return Result.succeed(parseDocument(text, options));
  } catch (cause) {
    if (isXmlParseError(cause)) {
      return Result.fail(cause);
    }
    return Result.fail(
      XmlParseError.make({
        message: Predicate.isError(cause) ? cause.message : globalThis.String(cause),
        position: -1,
        input: capParseErrorInput(text),
      })
    );
  }
};

/**
 * @description Expands the references in one run of raw text, strictly. Only the five predefined entities and well-formed character references are
 * expanded: decimal references are digits only, hexadecimal ones take a lowercase `x` and hex digits only, and the codepoint a reference names must
 * be permitted in the requested XML version (see `isPermittedXmlCodePoint`, which also refuses U+FFFE and U+FFFF). Everything else, a bare `&`
 * included, is a parse failure at the reference's position. This is deliberately not the public `EntityDecoder`: that port keeps its upstream
 * leniency for direct users, and letting it near a document produced values the renderer then refused and references nobody wrote.
 *
 * @param raw - Text read straight from the source, with references unexpanded.
 * @param xmlVersion - The version whose permitted codepoints apply.
 * @param position - Where `raw` starts in the document, so a failure points at the reference.
 * @param input - The capped source the failure carries.
 *
 * @returns The decoded text.
 *
 * @throws {XmlParseError} When a reference is unterminated, unknown, malformed, or names a forbidden codepoint.
 */
const decodeEntities = (raw: string, xmlVersion: XmlVersion, position: number, input: string): string => {
  // oxlint-disable-next-line effecttsgo/prefer-effect-string -- Effect's indexOf takes no position argument; the scan must resume at the cursor
  let amp = raw.indexOf('&');
  if (amp === -1) return raw; // nothing to expand: the common case, and no work

  const fail = (message: string, atAmp: number): never => {
    throw XmlParseError.make({ message, position: position + atAmp, input });
  };

  // One reference's expansion: a predefined entity, or the character a well-formed numeric reference names.
  const expandReference = (token: string, atAmp: number): string => {
    if (Option.getOrElse(String.charCodeAt(0)(token), () => -1) !== 35) {
      const replacement = PREDEFINED_ENTITIES.get(token);
      return replacement === undefined ? fail(`Unknown entity reference "&${token};"`, atAmp) : replacement;
    }
    const hex = Option.getOrElse(String.charCodeAt(1)(token), () => -1) === 120;
    const digits = hex ? String.slice(2)(token) : String.slice(1)(token);
    if (!(hex ? HEX_DIGITS : DECIMAL_DIGITS).test(digits)) fail(`Invalid character reference "&${token};"`, atAmp);
    const codepoint = Number.parseInt(digits, hex ? 16 : 10);
    if (!isPermittedXmlCodePoint(codepoint, xmlVersion)) {
      fail(
        codepoint <= 0x10_ff_ff
          ? `Character reference "&${token};" (U+${String.toUpperCase(codepoint.toString(16))}) is not permitted in XML ${xmlVersion}`
          : `Character reference "&${token};" is not permitted in XML ${xmlVersion}`,
        atAmp
      );
    }
    return globalThis.String.fromCodePoint(codepoint);
  };

  let out = '';
  let copied = 0;
  while (amp !== -1) {
    // oxlint-disable-next-line effecttsgo/prefer-effect-string -- Effect's indexOf takes no position argument; the scan must resume at the cursor
    const semi = raw.indexOf(';', amp + 1);
    if (semi === -1) fail('Unterminated entity reference', amp);
    const token = String.slice(amp + 1, semi)(raw);
    out += String.slice(copied, amp)(raw) + expandReference(token, amp);
    copied = semi + 1;
    // oxlint-disable-next-line effecttsgo/prefer-effect-string -- Effect's indexOf takes no position argument; the scan must resume at the cursor
    amp = raw.indexOf('&', copied);
  }
  return copied === 0 ? raw : out + String.slice(copied)(raw);
};
