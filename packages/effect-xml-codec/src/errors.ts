// The one way XML serialization can fail that a `SchemaIssue.Issue` does not already describe.
//
// A schema mismatch, such as a `number` where the document says `text`, is a
// `SchemaIssue.Issue` and comes from Effect's own parser. What is left is the
// part Effect knows nothing about: a document that is not well-formed XML, and a
// field name that cannot be written as one.

import * as Num from 'effect/Number';
import * as Option from 'effect/Option';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

/**
 * @description A document could not be read as XML.
 *
 * @example
 *   ```typescript
 *   import { XmlParseError } from '@endevops/effect-codec-xml';
 *
 *   const error = new XmlParseError({ message: 'Unclosed element', position: 12, input: '<a><b>' });
 *   ```;
 */
export class XmlParseError
  extends /*@__PURE__*/ Schema.TaggedError<XmlParseError, { readonly brand: unique symbol }>()('XmlParseError', {
    /**
     * @description What was wrong with the document.
     */
    message: Schema.String,

    /**
     * @description Character offset into the source text where the problem was found. `-1` when the failure is not tied to a position, such as
     * trailing content after the root element.
     */
    position: Schema.Finite,

    /**
     * @description The source text that failed to parse, so a caller can point at the problem without re-reading it. Capped at
     * {@link MAX_PARSE_ERROR_INPUT} characters: a longer document is carried truncated, with a `…[truncated]` marker, so a log line built from this
     * field cannot emit a whole large document.
     */
    input: Schema.String,
  }) {}

/**
 * @description The most source text an {@link XmlParseError} carries. A document longer than this is truncated and marked, so the field stays useful
 * for locating a failure without turning every log line into a document dump.
 */
export const MAX_PARSE_ERROR_INPUT = 1024;

/**
 * @description Caps source text for an {@link XmlParseError} at {@link MAX_PARSE_ERROR_INPUT} characters, marking a truncation instead of silently
 * ending mid-document.
 *
 * @param input - The source text to cap.
 *
 * @returns The text unchanged when it fits, and its first {@link MAX_PARSE_ERROR_INPUT} characters plus a marker when it does not.
 */
export const capParseErrorInput = (input: string): string => {
  if (input.length <= MAX_PARSE_ERROR_INPUT) return input;
  // Do not split a surrogate pair at the cap: end one code unit earlier when the boundary falls inside one.
  const last = Option.getOrElse(String.charCodeAt(MAX_PARSE_ERROR_INPUT - 1)(input), () => -1);
  const end = Num.between({ minimum: 0xd8_00, maximum: 0xdb_ff })(last) ? MAX_PARSE_ERROR_INPUT - 1 : MAX_PARSE_ERROR_INPUT;
  return `${String.slice(0, end)(input)}…[truncated]`;
};

/**
 * @description A value could not be written as XML. A field name that is not a legal XML name fails here, in `'error'` name mode; repair mode
 * rewrites the name instead. The depth cap fails here too, when a value nests past `maxDepth`. Reading uses {@link XmlParseError}, because the two
 * directions fail for different reasons and a caller recovering from one usually does not want to catch the other.
 *
 * @example
 *   ```typescript
 *   import { XmlRenderError } from '@endevops/effect-codec-xml';
 *
 *   const error = new XmlRenderError({ message: 'Invalid XML name "not a name"' });
 *   ```;
 */
export class XmlRenderError
  extends /*@__PURE__*/ Schema.TaggedError<XmlRenderError, { readonly brand: unique symbol }>()('XmlRenderError', {
    /**
     * @description What was wrong with the value.
     */
    message: Schema.String,
  }) {}
