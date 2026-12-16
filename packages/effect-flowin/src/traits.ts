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
import * as Option from 'effect/Option';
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
  IdempotencyToken,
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
  idempotencyTokenSymbol,
  keyDictionarySymbol,
  unionCasesSymbol,
  errorMatchersSymbol,
} from '@distilled.cloud/core/trait';

export {
  SensitiveValue,
  RawResponse,
  RawResponseRoot,
  BinaryResponse,
  sensitiveValueSymbol,
  rawResponseSymbol,
  rawResponseRootSymbol,
  binaryResponseSymbol,
} from '@distilled.cloud/core/protocol-rest';

const within = (bounds: Option.Option<{ readonly min?: number; readonly max?: number }>, value: number): boolean =>
  Option.isNone(bounds) ||
  ((Predicate.isUndefined(bounds.value.min) || value >= bounds.value.min) && (Predicate.isUndefined(bounds.value.max) || value <= bounds.value.max));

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

const hasLength = (bounds: Option.Option<{ readonly min?: number; readonly max?: number }>, value: unknown): boolean => {
  if (Predicate.isString(value) || Array.isArray(value)) return within(bounds, value.length);
  return true;
};

const matchesPattern = (pattern: Option.Option<string>, value: unknown): boolean =>
  Option.isNone(pattern) || !Predicate.isString(value) || new RegExp(pattern.value).test(value);

const withinRange = (bounds: Option.Option<{ readonly min?: number; readonly max?: number }>, value: unknown): boolean =>
  !Predicate.isNumber(value) || within(bounds, value);

/**
 * @description Appends a runtime check to a lite schema. Core's strict response checker reads `check` on lite declarations; the declaration keeps the
 * original node as a type parameter so `toEffect` and request encoding still see the underlying wire type.
 */
export type ValidateConstraints = {
  readonly length?: { readonly min?: number; readonly max?: number };
  readonly pattern?: string;
  readonly range?: { readonly min?: number; readonly max?: number };
};

export type ValidateSchema = { readonly ast: Node };

export function Validate(name: string): (constraints: ValidateConstraints) => (schema: ValidateSchema) => Lite;
export function Validate(name: string, constraints: ValidateConstraints): (schema: ValidateSchema) => Lite;
export function Validate(
  name: string,
  constraints?: ValidateConstraints
): ((constraints: ValidateConstraints) => (schema: ValidateSchema) => Lite) | ((schema: ValidateSchema) => Lite) {
  if (constraints === undefined) return (deferred: ValidateConstraints) => Validate(name, deferred);
  return (schema: ValidateSchema): Lite => {
    const check = (value: unknown): boolean =>
      hasBaseType(schema.ast._tag, value) &&
      hasLength(Option.fromUndefinedOr(constraints.length), value) &&
      matchesPattern(Option.fromUndefinedOr(constraints.pattern), value) &&
      withinRange(Option.fromUndefinedOr(constraints.range), value);

    return fromNode({ _tag: 'Declaration', typeParameters: [schema.ast], annotations: { ...schema.ast.annotations, identifier: name }, check });
  };
}
