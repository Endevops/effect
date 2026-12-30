import type { XmlValue } from '@endevops/effect-codec-xml';

import { parseXml, toCodecXml } from '@endevops/effect-codec-xml';
import * as Arbitrary from 'effect/Arbitrary';
import * as Array from 'effect/Array';
import * as Context from 'effect/Context';
import * as DateTime from 'effect/DateTime';
import * as Effect from 'effect/Effect';
import * as Number from 'effect/Number';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Record from 'effect/Record';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @description The direct child element names of an XML document, in document order. Attributes (`@`-prefixed) and character data are dropped, so the
 * result is the document's root-level `xsd:sequence`.
 *
 * @param xml - A compact XML string produced by `toCodecXml`.
 *
 * @returns The prefixed child element names, e.g. `['cbc:CustomizationID', 'cbc:ProfileID', ...]`.
 */
export const rootChildElementNames = (xml: string): ReadonlyArray<string> => {
  const value = Effect.runSync(parseXml(xml));
  if (!isRecord(value)) return [];
  return Array.filter(Record.keys<string, XmlValue | undefined>(value), key => !String.startsWith('@')(key) && key !== '#text');
};

/**
 * @description A date every generated `DateTime` is replaced with so the ISO-date check accepts the encoded document.
 */
const FIXED_DATE = DateTime.makeUnsafe('2024-01-15');

/**
 * @description Replaces every `DateTime` in a generated value with a fixed date. `Arbitrary` can generate dates whose year is not four digits, which
 * the `YYYY-MM-DD` check on the encoded side rejects.
 */
const sanitize = (value: unknown): unknown => {
  if (DateTime.isDateTime(value)) return FIXED_DATE;
  // Arbitrary strings can hold lone surrogates and control characters, which
  // are not XML 1.0 characters; the codec refuses to encode them.
  if (typeof value === 'string') {
    let cleaned = '';
    for (const char of value) {
      const codePoint = Option.getOrElse(String.codePointAt(char, 0), () => 0);
      const valid =
        codePoint === 0x09 ||
        codePoint === 0x0a ||
        codePoint === 0x0d ||
        Number.between(codePoint, { maximum: 0xd7_ff, minimum: 0x20 }) ||
        Number.between(codePoint, { maximum: 0xff_fd, minimum: 0xe0_00 }) ||
        Number.between(codePoint, { maximum: 0x10_ff_ff, minimum: 0x1_00_00 });
      cleaned += valid ? char : 'x';
    }
    return cleaned;
  }
  if (Array.isArray(value)) return Array.map(value, sanitize);
  if (isRecord(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    const entries = Array.map(Record.toEntries(value), ([key, item]) => [key, sanitize(item)] as const);
    return Record.fromEntries(entries);
  }
  return value;
};

/**
 * @description Samples a value for one field until it is present, preferring non-empty arrays. Optional and array fields are included so the
 * serialized element order covers every field.
 */
const sampleField = (fieldSchema: Schema.Constraint): unknown => {
  for (const size of [4, 10, 20, 40]) {
    const samples = Effect.runSync(Arbitrary.sampleEffect(Arbitrary.schema(fieldSchema), { count: 60, seed: 'peppol', size }));
    const nonEmptyArray = Array.findFirst(samples, value => Array.isArray(value) && value.length > 0);
    if (Option.isSome(nonEmptyArray)) return sanitize(nonEmptyArray.value);
    const defined = Array.findFirst(samples, value => value !== undefined);
    if (Option.isSome(defined)) return sanitize(defined.value);
  }
  throw new Error('Could not sample a defined value for a field');
};

/**
 * @description Builds a value with every field of a struct present by sampling each field in turn. The key order is the schema's field order, which
 * is the order the decoder assigns, so encoding serializes the elements in the same order.
 *
 * @param schema - A struct schema with more than one field.
 *
 * @returns A value assignable to the schema's decoded type, with all fields present.
 */
const buildFullSample = (schema: Schema.Top): Record<string, unknown> => {
  const fields = Predicate.hasProperty('fields')(schema) && isRecord(schema.fields) ? Record.toEntries(schema.fields) : [];
  const out: Record<string, unknown> = {};
  for (const [key, fieldSchema] of fields) {
    if (Schema.isSchema(fieldSchema)) out[key] = sampleField(fieldSchema);
  }
  return out;
};

/**
 * @description Encodes a fully populated sample of `schema` and returns its root child element names in document order. This is the order the
 * serializer writes for a decoded document.
 *
 * @param schema - The struct schema to serialize.
 *
 * @returns The serialized element order, e.g. `['cbc:CustomizationID', ...]`.
 */
export const serializedOrder = (schema: Schema.Top): ReadonlyArray<string> => {
  const sample = buildFullSample(schema);
  const codec = schema.pipe(toCodecXml());
  const xml = Effect.runSyncWith(Context.makeUnsafe<unknown>(new Map()))(Schema.encodeEffect(codec)(sample));
  return rootChildElementNames(xml);
};
