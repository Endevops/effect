/**
 * @description Flowin SDK trait surface -- hand-written.
 *
 * Re-exports the generic protocol traits from core so the generated service module imports everything from one place. Flowin's wire needs nothing
 * bespoke: bearer auth, JSON:API documents and raw XML payloads, so the generic REST vocabulary covers the whole surface. It also supplies
 * {@link Validate}, which turns the OpenAPI field constraints carried as Smithy traits into runtime schema checks.
 */
import type { Lite, Node } from '@distilled.cloud/core/schema-lite-impl';

import { fromNode } from '@distilled.cloud/core/schema-lite-impl';
import * as Array from 'effect/Array';
import * as Predicate from 'effect/Predicate';

export {
  Body,
  Header,
  Query,
  Label,
  Http,
  ResponseCode,
  HttpBody,
  FormDataFile,
  StringEncoded,
  KeyDictionary,
  UnionCases,
  applyErrorMatchers,
  getErrorMatchers,
  type HttpTrait,
  type ErrorMatcher,
  bodySymbol,
  headerSymbol,
  querySymbol,
  labelSymbol,
  httpSymbol,
  responseCodeSymbol,
  httpBodySymbol,
  formDataFileSymbol,
  stringEncodedSymbol,
  keyDictionarySymbol,
  unionCasesSymbol,
  errorMatchersSymbol,
} from '@distilled.cloud/core/trait';

export {
  SensitiveValue,
  RawResponse,
  RawResponseRoot,
  sensitiveValueSymbol,
  rawResponseSymbol,
  rawResponseRootSymbol,
} from '@distilled.cloud/core/protocol-rest';

const within = (bounds: { readonly min?: number; readonly max?: number } | undefined, value: number): boolean =>
  Predicate.isUndefined(bounds) ||
  ((Predicate.isUndefined(bounds.min) || value >= bounds.min) && (Predicate.isUndefined(bounds.max) || value <= bounds.max));

const hasBaseType = (tag: string, value: unknown): boolean => {
  switch (tag) {
    case 'String':
      return Predicate.isString(value);
    case 'Number':
      return Predicate.isNumber(value) && Number.isFinite(value);
    case 'Arrays':
      return Array.isArray(value);
    default:
      return true;
  }
};

const hasLength = (bounds: { readonly min?: number; readonly max?: number } | undefined, value: unknown): boolean => {
  if (Predicate.isString(value) || Array.isArray(value)) return within(bounds, value.length);
  return true;
};

const matchesPattern = (pattern: string | undefined, value: unknown): boolean =>
  Predicate.isUndefined(pattern) || !Predicate.isString(value) || new RegExp(pattern).test(value);

const withinRange = (bounds: { readonly min?: number; readonly max?: number } | undefined, value: unknown): boolean =>
  !Predicate.isNumber(value) || within(bounds, value);

/**
 * @description Appends a runtime check to a lite schema. Core's strict response checker reads `check` on lite declarations; the declaration keeps the
 * original node as a type parameter so `toEffect` and request encoding still see the underlying wire type.
 */
export const Validate =
  (
    name: string,
    constraints: {
      readonly length?: { readonly min?: number; readonly max?: number };
      readonly pattern?: string;
      readonly range?: { readonly min?: number; readonly max?: number };
    }
  ) =>
  (schema: { readonly ast: Node }): Lite => {
    const check = (value: unknown): boolean =>
      hasBaseType(schema.ast._tag, value) &&
      hasLength(constraints.length, value) &&
      matchesPattern(constraints.pattern, value) &&
      withinRange(constraints.range, value);

    return fromNode({ _tag: 'Declaration', typeParameters: [schema.ast], annotations: { ...schema.ast.annotations, identifier: name }, check });
  };
