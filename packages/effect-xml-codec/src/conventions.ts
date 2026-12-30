import * as Effect from 'effect/Effect';
import * as Function from 'effect/Function';
import * as Num from 'effect/Number';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

import type { XmlVersion } from './naming.ts';

import { capParseErrorInput, XmlParseError } from './errors.ts';
import { isQName, sanitize, validate } from './naming.ts';

const isXmlParseError = /*@__PURE__*/ Schema.is(XmlParseError);

/**
 * @description A character that cannot appear in an XML 1.0 document: its code unit and where it was found.
 */
export interface ForbiddenCharacter {
  readonly code: number;
  readonly index: number;
}

const isHighSurrogate = /*@__PURE__*/ Num.between({ minimum: 0xd8_00, maximum: 0xdb_ff });
const isLowSurrogate = /*@__PURE__*/ Num.between({ minimum: 0xdc_00, maximum: 0xdf_ff });
const isForbiddenCodeUnit = (code: number, xmlVersion: XmlVersion): boolean => {
  if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0xff_fe || code === 0xff_ff) return true;
  // XML 1.1 restricted characters may be written as references but must not appear literally. The C0 half is already covered above; the C1
  // half (U+007F to U+0084 and U+0086 to U+009F, U+0085 excepted) is this check.
  return xmlVersion === '1.1' && (Num.between({ minimum: 0x7f, maximum: 0x84 })(code) || Num.between({ minimum: 0x86, maximum: 0x9f })(code));
};

/**
 * @description Whether a codepoint may be named by a character reference in the given XML version. This is the version's `Char` production: XML 1.0
 * permits tab, newline and carriage return, U+0020 to U+D7FF, U+E000 to U+FFFD and the supplementary planes, so the C0 controls other than those
 * three and U+FFFE/U+FFFF are refused. XML 1.1 widens the first range down to U+0001, so every C0 and C1 control may be written as a reference there;
 * U+0000, the surrogate range and U+FFFE/U+FFFF stay refused in both.
 *
 * @param code - The codepoint a reference named.
 * @param xmlVersion - The version whose `Char` production applies.
 *
 * @returns Whether a reference to the codepoint is legal.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- internal helper, only called data-first from the parser
export const isPermittedXmlCodePoint = (code: number, xmlVersion: XmlVersion = '1.0'): boolean => {
  if (!Number.isFinite(code) || code < 0x01 || code > 0x10_ff_ff) return false;
  if (Num.between({ minimum: 0xd8_00, maximum: 0xdf_ff })(code)) return false;
  if (code === 0xff_fe || code === 0xff_ff) return false;
  if (xmlVersion === '1.1') return true;
  return (
    code === 0x09 ||
    code === 0x0a ||
    code === 0x0d ||
    Num.between({ minimum: 0x20, maximum: 0xd7_ff })(code) ||
    Num.between({ minimum: 0xe0_00, maximum: 0xff_fd })(code) ||
    code >= 0x1_00_00
  );
};

/**
 * @description The first character that cannot appear literally in a document of the given XML version, if any: a C0 control other than tab, newline
 * and carriage return (in 1.1 also the restricted C1 controls), a lone surrogate, or U+FFFE/U+FFFF.
 *
 * @param value - The text to scan.
 * @param xmlVersion - The version whose literal-character rules apply.
 *
 * @returns The first forbidden character and where it sits, or none.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- internal helper, only called data-first from the parser
export const firstForbiddenCharacter = (value: string, xmlVersion: XmlVersion = '1.0'): Option.Option<ForbiddenCharacter> => {
  for (let index = 0; index < value.length; index++) {
    const code = Option.getOrElse(String.charCodeAt(index)(value), () => -1);
    if (isHighSurrogate(code)) {
      const next = Option.getOrElse(String.charCodeAt(index + 1)(value), () => -1);
      if (isLowSurrogate(next)) {
        index += 1;
        continue;
      }
      return Option.some({ code, index });
    }
    if (isForbiddenCodeUnit(code, xmlVersion) || isLowSurrogate(code)) return Option.some({ code, index });
  }
  return Option.none();
};

/**
 * @description The key prefix that marks a field as an XML attribute. `@xmlns` is written as `xmlns="…"`.
 */
export const ATTRIBUTE_PREFIX = '@';

/**
 * @description The reserved key holding an element's character data, alongside its attributes and child elements.
 */
export const TEXT_KEY = '#text';

/**
 * @description The element name used when nothing else names the root. Matches the default Effect uses in `Schema.toEncoderXml`.
 */
export const DEFAULT_ROOT_NAME = 'root';

/**
 * @description The element name used for array members that have no natural name of their own. Matches the default in `Schema.toEncoderXml`.
 */
export const DEFAULT_ITEM_NAME = 'item';

/**
 * @description The namespace URI the `xml` prefix is bound to in every XML document, without a declaration. The `xmlns` prefix is reserved and bound
 * to the xmlns namespace; it is never usable as an element or attribute prefix.
 */
export const XML_NAMESPACE_URI = 'http://www.w3.org/XML/1998/namespace';

/**
 * @description What to do with a name that is not a legal XML name.
 *
 * - `repair` rewrites it into the nearest legal name. The default, because a serializer that silently produces a different tag name is worse than one
 *   that produces a legal one.
 * - `error` fails the render. Use it when a rewritten name would silently change the meaning of the document.
 * - `ignore` writes the name as given, producing a document that is not well-formed. Only useful when a downstream step rewrites names anyway.
 */
export type NameMode = 'error' | 'ignore' | 'repair';

/**
 * @description Options for {@link resolveName}.
 */
export interface ResolveNameOptions {
  /**
   * @description What to do with an illegal name. Defaults to `'repair'`.
   */
  readonly mode?: NameMode | undefined;

  /**
   * @description XML version to validate against. Defaults to `'1.0'`.
   */
  readonly xmlVersion?: XmlVersion | undefined;
}

/**
 * @description Whether a record key names an attribute rather than a child element.
 *
 * @param key - The key to classify.
 *
 * @returns Whether the key carries the {@link ATTRIBUTE_PREFIX}.
 */
export const isAttributeKey = (key: string): boolean => String.startsWith(ATTRIBUTE_PREFIX)(key) && key.length > 1;

/**
 * @description The attribute name a record key stands for: `@xmlns` becomes `xmlns`.
 *
 * @param key - A key that {@link isAttributeKey} accepted.
 *
 * @returns The name with the prefix removed.
 */
export const attributeName = (key: string): string => String.slice(1)(key);

/**
 * @description Whether a record key holds character data rather than a child element or an attribute.
 *
 * @param key - The key to classify.
 *
 * @returns Whether the key is the reserved {@link TEXT_KEY}.
 */
export const isTextKey = (key: string): boolean => key === TEXT_KEY;

/**
 * @description Whether a key is one this package reserves. Only {@link TEXT_KEY} is reserved today; every other key is read as a child element name.
 *
 * @param key - The key to classify.
 *
 * @returns Whether the key is reserved.
 */
export const isReservedKey = (key: string): boolean => isTextKey(key);

/**
 * @description Resolves a name to something legal in an XML document, synchronously. The renderer and the parser both resolve a name per element and
 * per attribute, and that is the codec's hot path, so the walk calls this directly and keeps the work in plain JavaScript. `'error'` mode reports an
 * illegal name by throwing an {@link XmlParseError}; the callers that need it in a typed channel use {@link resolveName}, which wraps this.
 *
 * @param name - The candidate element or attribute name.
 * @param options - Repair mode and XML version.
 *
 * @returns The name to write, unchanged when it was already legal.
 *
 * @throws {XmlParseError} When the name is illegal and the mode is `'error'`.
 */
export const resolveNameSync: { (name: string, options?: ResolveNameOptions): string; (options?: ResolveNameOptions): (name: string) => string } =
  /*@__PURE__*/ Function.dual(
    // A string in the first position is the name, never an options object.
    args => typeof args[0] === 'string',
    (name: string, { mode = 'repair', xmlVersion = '1.0' }: ResolveNameOptions = {}): string => {
      if (isQName(name, { xmlVersion })) return name;
      if (mode === 'ignore') return name;
      if (mode === 'repair') return sanitize(name, 'name', { replacement: '_' });

      // `validate` only fails for an unknown production, which `'qName'` is not, so
      // this runs a plain result and the failure is the reason the name is refused.
      const result = Effect.runSync(validate(name, 'qName', { xmlVersion }));
      const reason = !result.valid ? result.reason : 'is not a legal XML name';
      // oxlint-disable-next-line effecttsgo/global-json -- the message format quotes the name; a plain interpolation would change the reported text
      throw XmlParseError.make({ message: `Invalid XML name ${JSON.stringify(name)}: ${reason}`, position: -1, input: capParseErrorInput(name) });
    }
  );

/**
 * @description {@link resolveNameSync} with the thrown failure folded into a {@link Result}, so an effectful caller can carry it in a typed channel
 * without a try/catch of its own.
 *
 * @param name - The candidate element or attribute name.
 * @param options - Repair mode and XML version.
 *
 * @returns The resolved name, or the failure to report.
 */
const resolveNameResult = (name: string, options: ResolveNameOptions): Result.Result<string, XmlParseError> => {
  try {
    return Result.succeed(resolveNameSync(name, options));
  } catch (cause) {
    if (isXmlParseError(cause)) {
      return Result.fail(cause);
    }
    return Result.fail(
      XmlParseError.make({
        message: Predicate.isError(cause) ? cause.message : globalThis.String(cause),
        position: -1,
        input: capParseErrorInput(name),
      })
    );
  }
};

/**
 * @description Resolves a name to something legal in an XML document. The renderer and the parser both resolve a name per element and per attribute.
 * An illegal name under `'error'` mode is a rejection rather than a value, so this returns an `Effect` with the `XmlParseError` in its error channel
 * instead of throwing it. Callers `yield*` it and the failure composes with `catchTag` and the rest. The two internal call sites in `parse.ts` and
 * `render.ts` use {@link resolveNameSync} directly, because their walks are synchronous hot paths.
 *
 * @param name - The candidate element or attribute name.
 * @param options - Repair mode and XML version.
 *
 * @returns An effect producing the name to write, unchanged when it was already legal.
 */
export const resolveName: {
  (name: string, options?: ResolveNameOptions): Effect.Effect<string, XmlParseError>;
  (options?: ResolveNameOptions): (name: string) => Effect.Effect<string, XmlParseError>;
} = /*@__PURE__*/ Function.dual(
  // A string in the first position is the name, never an options object.
  args => typeof args[0] === 'string',
  (name: string, options: ResolveNameOptions = {}): Effect.Effect<string, XmlParseError> =>
    Effect.suspend(() => Effect.fromResult(resolveNameResult(name, options)))
);
