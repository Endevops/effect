// Namespaces: attributing an element to a namespace URI, and resolving that at
// the text boundary.
//
// A schema describes a value in local names. This module lets a schema node say
// which namespace its element belongs to, through Effect's own annotations:
//
//   - `xmlNamespace` is the namespace URI of the element. A field that carries
//     one has its element placed in that namespace; the field's name stays the
//     local name, so the schema does not hard-code a wire prefix.
//   - `xmlPrefix` is the wire prefix to write for that URI. When it is omitted
//     the namespace is written as the default namespace (`xmlns="…"`), and an
//     unprefixed element name is used.
//   - `xmlName` is the wire local name to write when it differs from the schema
//     field's own name. It applies to an element or an attribute, and a colon
//     is not allowed because the prefix comes from `xmlPrefix`.
//   - `xmlAttribute` marks a field as an attribute without the schema key
//     carrying the `@` prefix. A namespaced attribute still needs `xmlPrefix`,
//     because a default namespace does not apply to attributes.
//   - `xmlValue` marks one field as the element's character data, the `#text`
//     value, for an element that also carries attributes or children.
//
// An element's namespace is inherited by its descendants, as an XML default
// namespace is. An attribute never inherits: it is in a namespace only when it
// is annotated with one explicitly, because a default namespace does not apply
// to attributes.
//
// On encode, each element writes its own declaration when the prefix or default
// is not already in scope. On decode, the parser's own declarations are read
// into scope and every name is resolved to its URI, so a document that binds the
// same URI to a different prefix still decodes to the same value. The
// declaration attributes are dropped from the decoded value; the codec manages
// them, not the schema.
//
// The plan is built per local name, and a schema field is one local name. One
// local name cannot belong to two namespaces in one codec; the plan reports that
// when the codec is built rather than guessing.

import type * as Schema from 'effect/Schema';

import * as Array from 'effect/Array';
import * as Function from 'effect/Function';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Record from 'effect/Record';
import * as Result from 'effect/Result';
import * as SchemaAST from 'effect/SchemaAST';
import * as String from 'effect/String';

import type { XmlRecord, XmlValue } from './xml-value.ts';

import { ATTRIBUTE_PREFIX, isAttributeKey, TEXT_KEY, XML_NAMESPACE_URI } from './conventions.ts';

const isUnion = Predicate.isTagged('Union');
const isSuspend = Predicate.isTagged('Suspend');
const isArrays = Predicate.isTagged('Arrays');

declare module 'effect/Schema' {
  namespace Annotations {
    interface XmlAnnotations {
      /**
       * @description The namespace URI this schema's element belongs to. Read as the local name on the wire, with `xmlPrefix` choosing the prefix.
       */
      readonly xmlNamespace?: string | undefined;

      /**
       * @description The wire prefix to write for {@link xmlNamespace}. Omit it to write the namespace as the default (`xmlns="…"`) with unprefixed
       * element names.
       */
      readonly xmlPrefix?: string | undefined;

      /**
       * @description The local name to write for an element or attribute, when it differs from the schema key. A colon is not allowed here; the
       * prefix comes from {@link xmlPrefix}.
       */
      readonly xmlName?: string | undefined;

      /**
       * @description Whether this field is an XML attribute rather than a child element. Use it to keep the schema key a plain name instead of
       * carrying the `@` prefix. A namespaced attribute still needs `xmlPrefix`, because a default namespace does not apply to attributes.
       */
      readonly xmlAttribute?: boolean | undefined;

      /**
       * @description Whether this field holds the element's character data, the `#text` value, rather than a child element. It has no name, so it
       * cannot be combined with `xmlAttribute`, `xmlName`, or a namespace.
       */
      readonly xmlValue?: boolean | undefined;
    }

    interface Annotations extends XmlAnnotations {}
  }
}

/**
 * @description The annotation key holding an element's namespace URI.
 */
export const NAMESPACE_KEY = 'xmlNamespace';

/**
 * @description The annotation key holding the wire prefix for an element's namespace.
 */
export const PREFIX_KEY = 'xmlPrefix';

/**
 * @description The annotation key holding the wire local name for an element or attribute.
 */
export const NAME_KEY = 'xmlName';

/**
 * @description The annotation key marking a field as an XML attribute.
 */
export const ATTRIBUTE_KEY = 'xmlAttribute';

/**
 * @description The annotation key marking a field as the element's character data.
 */
export const VALUE_KEY = 'xmlValue';

/**
 * @description An element's namespace: the URI, and the prefix to write it with. An empty prefix is the default namespace.
 */
export interface XmlNamespace {
  readonly uri: string;
  readonly prefix: string;
}

/**
 * @description What one codec needs to place and resolve names: the namespace of every local name in the schema, the root element's namespace, and
 * the reverse lookup from a resolved `(uri, local)` back to the schema's key.
 */
export interface NamespacePlan {
  /**
   * @description The namespace of each field, keyed by the field's element path, so the same name nested differently stays apart.
   */
  readonly byKey: ReadonlyMap<string, XmlNamespace>;

  /**
   * @description The wire local name of each field that overrides the schema's own name with `xmlName`, keyed by the field's element path.
   */
  readonly nameByKey: ReadonlyMap<string, string>;

  /**
   * @description The paths of the fields that `xmlAttribute` marks as attributes but whose names do not carry the `@` prefix.
   */
  readonly attributeKeys: ReadonlySet<string>;

  /**
   * @description The value field of each element, keyed by the element's path. The root's path is {@link ROOT_ELEMENT}.
   */
  readonly valueByElement: ReadonlyMap<string, string>;

  /**
   * @description The paths of array fields that name their element with `xmlName`, so a single occurrence decodes as a one-member array.
   */
  readonly arrayKeys: ReadonlySet<string>;

  /**
   * @description The root element's namespace, or `undefined` when the root is unannotated.
   */
  readonly root: XmlNamespace | undefined;

  /**
   * @description The root element's local name from its `xmlName` annotation, or `undefined`.
   */
  readonly rootName: string | undefined;

  /**
   * @description The schema key for a resolved name, keyed by kind, `uri`, and local name. Lets a document with any prefix, and an element beside an
   * attribute of the same name, resolve back to the schema.
   */
  readonly byResolved: ReadonlyMap<string, string>;

  /**
   * @description The namespace a known field expects, keyed by parent path, kind, and local name. `Option.none()` is a field the schema places in no
   * namespace; a field with no entry carries no namespace constraint. Strict decoding compares a document's resolved URI against this.
   */
  readonly byLocal: ReadonlyMap<string, Option.Option<string>>;

  /**
   * @description Whether the root schema is an object that can carry its own `@xmlns` field (or any key at all, as a record can), so the default
   * namespace the root element is written in comes from the value rather than an annotation. Strict root checking then accepts any namespace for the
   * root element itself, because the schema states none; its children still resolve against whatever the document declares.
   */
  readonly rootAllowsAnyNamespace: boolean;
}

/**
 * @description The namespace an AST's own annotations declare, or `undefined`. `Schema.optional` and `Schema.suspend` wrap a node without moving its
 * annotation, so both are unwrapped to find the namespace the field actually carries.
 *
 * @param ast - The AST to read.
 *
 * @returns The namespace, or `undefined`.
 */
const annotationAt = (ast: SchemaAST.AST, key: string): unknown => {
  const seen = new Set<SchemaAST.AST>();
  const find = (node: SchemaAST.AST): unknown => {
    if (seen.has(node)) return undefined;
    seen.add(node);
    const value = SchemaAST.resolve(node)?.[key];
    if (value !== undefined) return value;
    if (isUnion(node)) {
      for (const member of node.types) {
        const found = find(member);
        if (found !== undefined) return found;
      }
      return undefined;
    }
    return isSuspend(node) ? find(node.thunk()) : undefined;
  };
  return find(ast);
};

/**
 * @description The namespace an AST's own annotations declare, or `undefined`. `Schema.optional` and `Schema.suspend` wrap a node without moving its
 * annotation, so both are unwrapped to find the namespace the field carries.
 *
 * @param ast - The AST to read.
 *
 * @returns The namespace, or `Option.none()`.
 */
const namespaceOf = (ast: SchemaAST.AST): Option.Option<XmlNamespace> => {
  const uri = annotationAt(ast, NAMESPACE_KEY);
  if (!Predicate.isString(uri)) return Option.none();
  const prefix = annotationAt(ast, PREFIX_KEY);
  return Option.some({ uri, prefix: Predicate.isString(prefix) ? prefix : '' });
};

/**
 * @description The wire local name an AST's own annotations declare, or `Option.none()`.
 *
 * @param ast - The AST to read.
 *
 * @returns The local name, or `Option.none()`.
 */
const nameOf = (ast: SchemaAST.AST): Option.Option<string> => {
  const name = annotationAt(ast, NAME_KEY);
  return Predicate.isString(name) ? Option.some(name) : Option.none();
};

/**
 * @description The namespace a property carries when its annotation was attached with `Schema.annotateKey` rather than to the field's schema.
 *
 * @param ast - The property's value AST, whose context holds the key annotations.
 *
 * @returns The namespace, or `Option.none()`.
 */
const keyNamespaceOf = (ast: SchemaAST.AST): Option.Option<XmlNamespace> => {
  const annotations = ast.context?.annotations;
  const uri = annotations?.[NAMESPACE_KEY];
  if (!Predicate.isString(uri)) return Option.none();
  const prefix = annotations?.[PREFIX_KEY];
  return Option.some({ uri, prefix: Predicate.isString(prefix) ? prefix : '' });
};

/**
 * @description The wire local name a property's key annotations declare, or `Option.none()`.
 *
 * @param ast - The property's value AST, whose context holds the key annotations.
 *
 * @returns The local name, or `Option.none()`.
 */
const keyNameOf = (ast: SchemaAST.AST): Option.Option<string> => {
  const name = ast.context?.annotations?.[NAME_KEY];
  return Predicate.isString(name) ? Option.some(name) : Option.none();
};

/**
 * @description Whether an AST's own annotations mark the field as an XML attribute.
 *
 * @param ast - The AST to read.
 *
 * @returns Whether the annotation is set.
 */
const attributeOf = (ast: SchemaAST.AST): boolean => annotationAt(ast, ATTRIBUTE_KEY) === true;

/**
 * @description Whether a property's key annotations mark the field as an XML attribute.
 *
 * @param ast - The property's value AST, whose context holds the key annotations.
 *
 * @returns Whether the annotation is set.
 */
const keyAttributeOf = (ast: SchemaAST.AST): boolean => ast.context?.annotations?.[ATTRIBUTE_KEY] === true;

/**
 * @description Whether an AST's own annotations mark the field as the element's character data.
 *
 * @param ast - The AST to read.
 *
 * @returns Whether the annotation is set.
 */
const valueOf = (ast: SchemaAST.AST): boolean => annotationAt(ast, VALUE_KEY) === true;

/**
 * @description Whether a property's key annotations mark the field as the element's character data.
 *
 * @param ast - The property's value AST, whose context holds the key annotations.
 *
 * @returns Whether the annotation is set.
 */
const keyValueOf = (ast: SchemaAST.AST): boolean => ast.context?.annotations?.[VALUE_KEY] === true;

/**
 * @description Whether a struct property holds the element's character data, marked with `xmlValue` on its schema or its key.
 *
 * @param ast - The property's value AST.
 *
 * @returns Whether the property is the value.
 */
const isValueProperty = (ast: SchemaAST.AST): boolean => keyValueOf(ast) || valueOf(ast);

/**
 * @description The local name a schema key names, with the attribute prefix removed. This is what a declaration resolves to.
 *
 * @param key - The schema key.
 *
 * @returns The local name.
 */
const localName = (key: string): string => (isAttributeKey(key) ? String.slice(ATTRIBUTE_PREFIX.length)(key) : key);

/**
 * @description The path of the root element. A plan is keyed by the path of the element a field belongs to, so the same name nested differently stays
 * apart. The path is the schema keys from the root joined by {@link PATH_SEPARATOR}.
 */
export const ROOT_ELEMENT = '';

/**
 * @description The separator between the schema keys in an element path. A NUL is not a legal XML name character, so it cannot collide with a key.
 */
const PATH_SEPARATOR = '\u0000';

/**
 * @description The path of a child element, appended to its parent's path.
 *
 * @param parent - The parent element's path.
 * @param key - The child's schema key.
 *
 * @returns The child's path.
 */
const childPath = (parent: string, key: string): string => (parent === ROOT_ELEMENT ? key : `${parent}${PATH_SEPARATOR}${key}`);

/**
 * @description The schema key at the end of an element path.
 *
 * @param path - The element path.
 *
 * @returns The schema key of the element itself.
 */
const pathKey = (path: string): string => {
  const at = Option.getOrElse(String.lastIndexOf(PATH_SEPARATOR)(path), () => -1);
  return at === -1 ? path : String.slice(at + 1)(path);
};

/**
 * @description Whether a field is an attribute: the key at the end of its path carries the `@` prefix, or `xmlAttribute` marks the field.
 *
 * @param plan - The namespace plan.
 * @param path - The field's element path.
 *
 * @returns Whether the field is an attribute.
 */
const isAttributeOf = (plan: NamespacePlan, path: string): boolean => isAttributeKey(pathKey(path)) || plan.attributeKeys.has(path);

/**
 * @description The wire local name of a field: its `xmlName` override, or the key at the end of its path with the attribute prefix removed.
 *
 * @param plan - The namespace plan.
 * @param path - The field's element path.
 *
 * @returns The local name.
 */
const localOf = (plan: NamespacePlan, path: string): string => plan.nameByKey.get(path) ?? localName(pathKey(path));

/**
 * @description The reverse-lookup key for a resolved wire name. The attribute flag is part of it, so an element and an attribute of the same local
 * name in the same namespace stay distinct, and `Option.none()` (no namespace at all) is kept apart from an empty-string URI, so the two never
 * resolve to the same field.
 *
 * @param isAttribute - Whether the name is an attribute.
 * @param uri - The resolved namespace URI, or `Option.none()`.
 * @param local - The resolved local name.
 *
 * @returns The lookup key.
 */
const resolvedKey = (isAttribute: boolean, uri: Option.Option<string>, local: string): string =>
  `${isAttribute ? ATTRIBUTE_PREFIX : ''}${Option.isSome(uri) ? `U${uri.value}` : 'N'}\u0000${local}`;

/**
 * @description The path of the parent element, one segment shorter than the field's own path.
 *
 * @param path - The field's element path.
 *
 * @returns The parent element's path, or the root sentinel.
 */
const parentPath = (path: string): string => {
  const at = Option.getOrElse(String.lastIndexOf(PATH_SEPARATOR)(path), () => -1);
  return at === -1 ? ROOT_ELEMENT : String.slice(0, at)(path);
};

/**
 * @description The reverse-lookup key for a wire name under one parent element. The parent's path is part of it, so the same wire name under two
 * parents resolves to each parent's own field.
 *
 * @param parent - The parent element's path.
 * @param resolved - A name from {@link resolvedKey}.
 *
 * @returns The lookup key.
 */
const lookupKey = (parent: string, resolved: string): string => `${parent}\u0001${resolved}`;

/**
 * @description The mutable state one namespace scan carries: the plan under construction, the local names that resolve to more than one namespace,
 * and the AST nodes already visited so a recursive schema terminates.
 */
interface Scan {
  readonly byKey: Map<string, XmlNamespace>;
  readonly nameByKey: Map<string, string>;
  readonly attributeKeys: Set<string>;
  readonly valueByElement: Map<string, string>;
  readonly arrayKeys: Set<string>;
  readonly problems: Array<string>;
  rootDeclaresDefault: boolean;
  /**
   * @description The AST nodes on the current scan path. A recursive schema terminates because the `Suspend` node is still on the path when its thunk
   * is reached, and a schema reused under two sibling paths is scanned once per path because each node is removed again on the way back out.
   */
  readonly seen: Set<SchemaAST.AST>;
}

/**
 * @description Records a field's namespace, reporting a local name that would belong to two namespaces at once.
 *
 * @param scan - The scan state.
 * @param path - The field's element path.
 * @param namespace - The namespace, or `Option.none()` when the field has none.
 */
const record = (scan: Scan, path: string, namespace: Option.Option<XmlNamespace>): void => {
  if (Option.isNone(namespace)) {
    return;
  }

  const current = namespace.value;
  const previous = scan.byKey.get(path);
  if (Predicate.isNotUndefined(previous) && (previous.uri !== current.uri || previous.prefix !== current.prefix)) {
    scan.problems.push(
      `the local name "${pathKey(path)}" belongs to more than one namespace (${previous.uri}:${previous.prefix} vs ${current.uri}:${current.prefix})`
    );
  } else {
    scan.byKey.set(path, current);
  }
};

/**
 * @description Records a field's `xmlName` override, refusing one that carries a prefix because the prefix comes from `xmlPrefix`.
 *
 * @param scan - The scan state.
 * @param path - The field's element path.
 * @param name - The annotated local name, or `Option.none()`.
 */
const recordName = (scan: Scan, path: string, name: Option.Option<string>): void => {
  if (Option.isNone(name)) return;

  if (String.includes(':')(name.value)) {
    scan.problems.push(`xmlName "${name.value}" on "${pathKey(path)}" must be a local name; use xmlPrefix for the prefix`);
  } else {
    scan.nameByKey.set(path, name.value);
  }
};

/**
 * @description Records a field's namespace, refusing the two annotations that cannot be honored: a namespaced field whose name already carries a
 * prefix, and a namespaced attribute without a prefix, because a default namespace does not apply to attributes.
 *
 * @param scan - The scan state.
 * @param path - The field's element path.
 * @param isAttribute - Whether the field is an attribute.
 * @param field - The field's own namespace, or `Option.none()`.
 * @param inherited - The namespace the enclosing element passes down.
 */
const recordFieldNamespace = (
  scan: Scan,
  path: string,
  isAttribute: boolean,
  field: Option.Option<XmlNamespace>,
  inherited: Option.Option<XmlNamespace>
): void => {
  const key = pathKey(path);
  if (Option.isSome(field) && String.includes(':')(key)) {
    scan.problems.push(`"${key}" already carries a prefix, so it cannot also carry a namespace annotation`);
  } else if (isAttribute && Option.isSome(field) && field.value.prefix === '') {
    scan.problems.push(`the attribute "${key}" needs xmlPrefix, because a default namespace does not apply to attributes`);
  } else {
    record(scan, path, isAttribute ? field : Option.orElse(field, () => inherited));
  }
};

/**
 * @description Whether a struct property is an attribute: its key carries the `@` prefix, or its own or key annotation marks it.
 *
 * @param key - The schema key.
 * @param ast - The property's value AST.
 *
 * @returns Whether the property is an attribute.
 */
const isAttributeProperty = (key: string, ast: SchemaAST.AST): boolean => isAttributeKey(key) || keyAttributeOf(ast) || attributeOf(ast);

/**
 * @description Notes a field that `xmlAttribute` marks as an attribute but whose name does not carry the `@` prefix.
 *
 * @param scan - The scan state.
 * @param path - The field's element path.
 * @param isAttribute - Whether the field is an attribute.
 */
const noteAttribute = (scan: Scan, path: string, isAttribute: boolean): void => {
  if (isAttribute && !isAttributeKey(pathKey(path))) {
    scan.attributeKeys.add(path);
  }
};

/**
 * @description Records a field marked `xmlValue` against the element that owns it, refusing the annotations a value cannot combine with: character
 * data has no name and no namespace, and an element has room for only one value.
 *
 * @param scan - The scan state.
 * @param elementPath - The path of the element the field belongs to, or the root sentinel.
 * @param valueKey - The schema key of the value field.
 * @param isAttribute - Whether the field is an attribute.
 * @param name - The field's `xmlName` override, or `Option.none()`.
 * @param field - The field's own namespace, or `Option.none()`.
 */
const recordValue = (
  scan: Scan,
  elementPath: string,
  valueKey: string,
  isAttribute: boolean,
  name: Option.Option<string>,
  field: Option.Option<XmlNamespace>
): void => {
  if (isAttribute) scan.problems.push(`the field "${valueKey}" is marked as both an attribute and the element's value`);
  else if (Option.isSome(name)) scan.problems.push(`the value field "${valueKey}" cannot have an xmlName, because character data has no name`);
  else if (Option.isSome(field)) scan.problems.push(`the value field "${valueKey}" cannot have a namespace, because character data has none`);
  else {
    const previous = scan.valueByElement.get(elementPath);
    if (Predicate.isNotUndefined(previous) && previous !== valueKey) {
      scan.problems.push(
        `the element "${elementPath === ROOT_ELEMENT ? 'root' : elementPath}" has more than one value field, "${previous}" and "${valueKey}"`
      );
    } else {
      scan.valueByElement.set(elementPath, valueKey);
    }
  }
};

/**
 * @description Records one struct property: its `xmlName`, its namespace, and the namespace its descendants inherit. An attribute carries a namespace
 * only when annotated; an element field falls back to the namespace it inherits. A value field is character data, so it is recorded against its
 * element instead.
 *
 * @param scan - The scan state.
 * @param property - The property signature.
 * @param inherited - The namespace the enclosing element passes down.
 * @param elementPath - The path of the element the property belongs to, or the root sentinel.
 */
const scanProperty = (scan: Scan, property: SchemaAST.PropertySignature, inherited: Option.Option<XmlNamespace>, elementPath: string): void => {
  const key = Predicate.isString(property.name) ? property.name : globalThis.String(property.name);
  if (elementPath === ROOT_ELEMENT && key === `${ATTRIBUTE_PREFIX}xmlns`) scan.rootDeclaresDefault = true;
  const path = childPath(elementPath, key);
  const isAttribute = isAttributeProperty(key, property.type);
  const isValue = isValueProperty(property.type);
  const name = Option.orElse(keyNameOf(property.type), () => nameOf(property.type));
  const field = Option.orElse(keyNamespaceOf(property.type), () => namespaceOf(property.type));
  if (isValue) recordValue(scan, elementPath, key, isAttribute, name, field);
  else {
    noteAttribute(scan, path, isAttribute);
    recordName(scan, path, name);
    recordFieldNamespace(scan, path, isAttribute, field, inherited);
  }
  scanNode(scan, property.type, isAttribute ? inherited : Option.orElse(field, () => inherited), path);
};

/**
 * @description Walks a list of child ASTs under one inherited namespace.
 *
 * @param scan - The scan state.
 * @param nodes - The child ASTs.
 * @param inherited - The namespace they inherit.
 * @param elementPath - The path of the element they belong to, or the root sentinel.
 */
const scanAll = (scan: Scan, nodes: ReadonlyArray<SchemaAST.AST>, inherited: Option.Option<XmlNamespace>, elementPath: string): void => {
  for (const node of nodes) scanNode(scan, node, inherited, elementPath);
};

/**
 * @description Records the names in one object node: its properties and its index signatures, each under the namespace the object passes down.
 *
 * @param scan - The scan state.
 * @param ast - The object AST.
 * @param namespace - The namespace the object passes to its members.
 * @param elementPath - The path of the element the object describes, or the root sentinel.
 */
const scanObject = (scan: Scan, ast: SchemaAST.Objects, namespace: Option.Option<XmlNamespace>, elementPath: string): void => {
  if (elementPath === ROOT_ELEMENT && ast.indexSignatures.length > 0) scan.rootDeclaresDefault = true;
  for (const property of ast.propertySignatures) {
    scanProperty(scan, property, namespace, elementPath);
  }
  for (const index of ast.indexSignatures) {
    scanNode(scan, index.type, namespace, elementPath);
  }
};

/**
 * @description Notes an array field that names its element with `xmlName`, so the decoder reads a single occurrence as a one-member array. An unnamed
 * array keeps the ambiguity and does not wrap.
 *
 * @param scan - The scan state.
 * @param ast - The AST being scanned.
 * @param elementPath - The path of the field the AST describes.
 */
const noteArray = (scan: Scan, ast: SchemaAST.AST, elementPath: string): void => {
  if (isArrays(ast) && scan.nameByKey.has(elementPath)) {
    scan.arrayKeys.add(elementPath);
  }
};

/**
 * @description Records every name in one schema AST, carrying the namespace an element passes to its descendants and the element the names belong to.
 *
 * @param scan - The scan state.
 * @param ast - The AST to walk.
 * @param inherited - The namespace the enclosing element passes down.
 * @param elementPath - The path of the element this AST describes, or the root sentinel.
 */
const scanNode = (scan: Scan, ast: SchemaAST.AST, inherited: Option.Option<XmlNamespace>, elementPath: string): void => {
  if (scan.seen.has(ast)) return;
  scan.seen.add(ast);
  try {
    noteArray(scan, ast, elementPath);
    const namespace = Option.orElse(namespaceOf(ast), () => inherited);
    switch (ast._tag) {
      case 'Objects':
        scanObject(scan, ast, namespace, elementPath);
        return;
      case 'Arrays':
        scanAll(scan, [...ast.elements, ...ast.rest], namespace, elementPath);
        return;
      case 'Union':
        scanAll(scan, ast.types, namespace, elementPath);
        return;
      case 'Suspend':
        scanNode(scan, ast.thunk(), namespace, elementPath);
        return;
      case 'Declaration':
        scanAll(scan, ast.typeParameters, namespace, elementPath);
        return;
      default:
        return;
    }
  } finally {
    scan.seen.delete(ast);
  }
};

/**
 * @description Collects the namespace and name of every field in a schema. Descendant elements inherit a namespace, as they inherit a default
 * namespace, and an element field records its own namespace, so encode and decode can find it by the local name alone.
 *
 * @param schema - The schema to walk.
 *
 * @returns The plan, or the annotations that cannot be honored.
 */
export const namespacePlan = (schema: Schema.Constraint): { readonly plan: NamespacePlan } | { readonly error: string } => {
  const scan: Scan = {
    byKey: new Map(),
    nameByKey: new Map(),
    attributeKeys: new Set(),
    valueByElement: new Map(),
    arrayKeys: new Set(),
    problems: [],
    rootDeclaresDefault: false,
    seen: new Set(),
  };
  scanNode(scan, schema.ast, Option.none(), ROOT_ELEMENT);

  const byResolved = new Map<string, string>();
  const byWire = new Map<string, string>();
  const byLocal = new Map<string, Option.Option<string>>();
  for (const path of new Set([...scan.byKey.keys(), ...scan.nameByKey.keys(), ...scan.attributeKeys])) {
    const key = pathKey(path);
    const namespace = scan.byKey.get(path);
    const isAttribute = isAttributeKey(key) || scan.attributeKeys.has(path);
    const local = scan.nameByKey.get(path) ?? localName(key);
    const resolved = lookupKey(parentPath(path), resolvedKey(isAttribute, Option.fromUndefinedOr(namespace?.uri), local));
    const previous = byResolved.get(resolved);
    const wireKey = lookupKey(parentPath(path), resolvedKey(isAttribute, Option.none(), local));
    const previousWire = byWire.get(wireKey);

    if (previousWire !== undefined && previousWire !== key) {
      scan.problems.push(`"${previousWire}" and "${key}" both resolve to "${local}" under the same element`);
    } else {
      byWire.set(wireKey, key);
    }
    if (previous !== undefined && previous !== key) {
      scan.problems.push(`"${previous}" and "${key}" both resolve to "${local}" under the same element`);
    } else {
      byResolved.set(resolved, key);
    }
    byLocal.set(lookupKey(parentPath(path), resolvedKey(isAttribute, Option.none(), local)), Option.fromUndefinedOr(namespace?.uri));
  }

  if (scan.problems.length > 0) {
    return { error: Array.join(';\n\t- ')([...new Set(scan.problems)]) };
  }

  return {
    plan: {
      byKey: scan.byKey,
      nameByKey: scan.nameByKey,
      attributeKeys: scan.attributeKeys,
      valueByElement: scan.valueByElement,
      arrayKeys: scan.arrayKeys,
      root: Option.getOrUndefined(namespaceOf(schema.ast)),
      rootName: Option.getOrUndefined(nameOf(schema.ast)),
      rootAllowsAnyNamespace: scan.rootDeclaresDefault,
      byResolved,
      byLocal,
    },
  };
};

/**
 * @description Whether a key is a namespace declaration the codec manages: `@xmlns` or `@xmlns:prefix`.
 *
 * @param key - The record key.
 *
 * @returns Whether the key is a declaration.
 */
const isDeclarationKey = (key: string): boolean => key === `${ATTRIBUTE_PREFIX}xmlns` || String.startsWith(`${ATTRIBUTE_PREFIX}xmlns:`)(key);

/**
 * @description The prefix a declaration key carries, or `''` for the default namespace.
 *
 * @param key - A key {@link isDeclarationKey} accepted.
 *
 * @returns The prefix.
 */
const declarationPrefix = (key: string): string => (key === `${ATTRIBUTE_PREFIX}xmlns` ? '' : String.slice(`${ATTRIBUTE_PREFIX}xmlns:`.length)(key));

/**
 * @description Writes the declaration for a namespace into an element's record, when the scope does not already bind it. A prefixed namespace is
 * declared as `xmlns:prefix`; the default namespace as `xmlns`; and an element that leaves a default namespace in scope for no namespace of its own
 * clears it with `xmlns=""`.
 *
 * @param out - The element's record, written in place.
 * @param scope - The in-scope prefix bindings, updated in place.
 * @param namespace - The element's namespace, or `Option.none()`.
 */
const declare = (out: Record<string, XmlValue>, scope: Record<string, string | undefined>, namespace: Option.Option<XmlNamespace>): void => {
  if (Option.isSome(namespace) && namespace.value.prefix !== '') {
    if (scope[namespace.value.prefix] === namespace.value.uri) return;
    out[`${ATTRIBUTE_PREFIX}xmlns:${namespace.value.prefix}`] = namespace.value.uri;
    scope[namespace.value.prefix] = namespace.value.uri;
    return;
  }

  if (Option.isSome(namespace)) {
    if (scope[''] === namespace.value.uri) return;
    out[`${ATTRIBUTE_PREFIX}xmlns`] = namespace.value.uri;
    scope[''] = namespace.value.uri;
    return;
  }

  if (Predicate.isUndefined(scope[''])) return;

  out[`${ATTRIBUTE_PREFIX}xmlns`] = '';
  scope[''] = undefined;
};

/**
 * @description The wire key for one field: the local name with the prefix its namespace declares, or the local name unchanged when there is no
 * prefix.
 *
 * @param plan - The namespace plan.
 * @param path - The field's element path.
 * @param namespace - The field's namespace, or `Option.none()`.
 *
 * @returns The key to write.
 */
const wireKey = (plan: NamespacePlan, path: string, namespace: Option.Option<XmlNamespace>): string => {
  const isAttribute = isAttributeOf(plan, path);
  const local = localOf(plan, path);

  if (Option.isNone(namespace) || namespace.value.prefix === '') {
    return isAttribute ? `${ATTRIBUTE_PREFIX}${local}` : local;
  }

  return `${isAttribute ? ATTRIBUTE_PREFIX : ''}${namespace.value.prefix}:${local}`;
};

/**
 * @description Writes one record's fields under the element's scope: an attribute is a leaf and declares its prefix on this element, the value field
 * becomes the element's character data, and a child element recurses with its own namespace.
 *
 * @param value - The element's record, keyed by the schema's local names.
 * @param plan - The namespace plan.
 * @param out - The wire record, written in place.
 * @param scope - The prefix bindings in scope for this element.
 * @param elementPath - The path of this element, or the root sentinel.
 */
const encodeFields = (
  value: XmlRecord,
  plan: NamespacePlan,
  out: Record<string, XmlValue>,
  scope: Record<string, string | undefined>,
  elementPath: string
): void => {
  const valueKey = plan.valueByElement.get(elementPath);
  for (const [key, child] of Record.toEntries(value)) {
    if (isDeclarationKey(key)) {
      continue;
    }

    if (key === valueKey) {
      out[TEXT_KEY] = child;
      continue;
    }

    const path = childPath(elementPath, key);
    const childNamespace = Option.fromUndefinedOr(plan.byKey.get(path));
    if (isAttributeOf(plan, path)) {
      if (Option.isSome(childNamespace)) {
        declare(out, scope, childNamespace);
      }
      out[wireKey(plan, path, childNamespace)] = child;
      continue;
    }

    out[wireKey(plan, path, childNamespace)] = encodeNames(child, plan, childNamespace, scope, path);
  }
};

/**
 * @description Rewrites a value tree into its namespaced wire form: every field with a plan entry gets its prefix, and every element declares the
 * namespace its subtree uses. A leaf that has to carry a declaration is wrapped as a `#text` record so the attribute has somewhere to live.
 *
 * @param value - The value tree, keyed by the schema's local names.
 * @param plan - The namespace plan.
 * @param namespace - This element's namespace.
 * @param scope - The prefix bindings in scope above this element.
 * @param elementPath - The path of this element, or the root sentinel.
 *
 * @returns The wire tree.
 */
export const encodeNames: {
  (
    value: XmlValue,
    plan: NamespacePlan,
    namespace: Option.Option<XmlNamespace>,
    scope: Record<string, string | undefined>,
    elementPath: string
  ): XmlValue;
  (
    plan: NamespacePlan,
    namespace: Option.Option<XmlNamespace>,
    scope: Record<string, string | undefined>,
    elementPath: string
  ): (value: XmlValue) => XmlValue;
} = Function.dual(
  // The data-first form takes five arguments, the curried form four, so the arity is the discriminator.
  5,
  (
    value: XmlValue,
    plan: NamespacePlan,
    namespace: Option.Option<XmlNamespace>,
    scope: Record<string, string | undefined>,
    elementPath: string
  ): XmlValue => {
    if (Array.isArray(value)) {
      return Array.map((member: XmlValue) => encodeNames(member, plan, namespace, scope, elementPath))(value);
    }

    // No prototype on either record, as in the parser: a field name or a
    // namespace prefix can be `__proto__` or `constructor`, which a plain
    // object would read through inherited members or store as a prototype.
    const out: Record<string, XmlValue> = Object.create(null);
    const inner: Record<string, string | undefined> = Object.assign(Object.create(null), scope);
    declare(out, inner, namespace);

    if (Predicate.isUndefined(value)) {
      return undefined;
    }
    if (Predicate.isString(value)) {
      if (Record.keys(out).length === 0) return value;
      out[TEXT_KEY] = value;
      return out;
    }
    // `Predicate.isObject` narrows to a generic index signature, so the value
    // tree's own record type is named here.
    if (!Predicate.isObject(value)) {
      return value;
    }

    encodeFields(value as XmlRecord, plan, out, inner, elementPath);
    return out;
  }
);

/**
 * @description Resolves a wire name to its URI and local name against the in-scope bindings. An unprefixed element takes the default namespace; an
 * unprefixed attribute has no namespace, because a default namespace does not apply to attributes.
 *
 * @param name - The name as written, without the attribute prefix.
 * @param isAttribute - Whether the name belongs to an attribute.
 * @param scope - The in-scope prefix bindings.
 *
 * @returns The resolved URI (possibly `undefined`) and local name.
 */
const resolveName = (
  name: string,
  isAttribute: boolean,
  scope: Record<string, string | undefined>
): { readonly uri: string | undefined; readonly local: string } => {
  const colon = Option.getOrElse(String.indexOf(':')(name), () => -1);
  if (colon === -1) return { uri: isAttribute ? undefined : scope[''], local: name };
  const prefix = String.slice(0, colon)(name);
  // The `xml` prefix is bound in every document without a declaration.
  return { uri: prefix === 'xml' ? XML_NAMESPACE_URI : scope[prefix], local: String.slice(colon + 1)(name) };
};

/**
 * @description Reads an element's declarations into a fresh scope that falls back to the enclosing one.
 *
 * @param value - The element's record.
 * @param scope - The bindings in scope above the element.
 *
 * @returns The element's own scope.
 */
const scopeOf = (value: XmlRecord, scope: Record<string, string | undefined>): Record<string, string | undefined> => {
  // No prototype, so resolving a prefix the document never declared reads
  // `undefined` rather than an inherited `Object.prototype` member.
  const inner: Record<string, string | undefined> = Object.assign(Object.create(null), scope);

  for (const [key, declaration] of Record.toEntries(value)) {
    if (isDeclarationKey(key) && Predicate.isString(declaration)) {
      inner[declarationPrefix(key)] = declaration;
    }
  }

  return inner;
};

/**
 * @description A strict-decoding failure located in the schema: the message, and the schema-key path of the field it belongs to, root first. The
 * codec turns it into a `SchemaIssue.Pointer` at that path, the same shape a field mismatch carries.
 */
export interface DecodeFailure {
  readonly message: string;
  readonly path: ReadonlyArray<string>;
}

/**
 * @description The schema-key segments of an element path, root first.
 */
const pathOf = (elementPath: string): ReadonlyArray<string> => (elementPath === ROOT_ELEMENT ? [] : String.split(PATH_SEPARATOR)(elementPath));

/**
 * @description How a resolved URI reads in a failure message: no namespace at all, which an empty binding and a missing one both amount to for an
 * element, against the URI actually found.
 */
const describeUri = (uri: Option.Option<string>): string => (Option.isSome(uri) && uri.value !== '' ? `namespace "${uri.value}"` : 'no namespace');

/**
 * @description The schema key a wire key resolves to under one parent element: the plan's key for its URI and local name, or the local name when the
 * schema left it unannotated. In strict mode a name written with an undeclared prefix fails, and so does a known field whose resolved URI is not the
 * namespace the plan expects for it - a known field placed in no namespace expects the document to leave it out of one.
 *
 * @param plan - The namespace plan.
 * @param parent - The parent element's path.
 * @param key - The wire key.
 * @param scope - The in-scope prefix bindings.
 * @param strict - Whether to verify prefixes and expected namespaces.
 *
 * @returns The schema key, or the message describing the mismatch.
 */
/**
 * @description The strict-mode failure for a written name whose prefix no declaration in scope binds, or `Option.none()` when it binds or the name
 * carries no prefix.
 */
/**
 * @description The schema key a known field resolves to at its expected namespace, or the fallback local key when the plan does not constrain the
 * name. Used only to locate a failure at the field the document meant.
 */
const expectedKeyOf = (
  plan: NamespacePlan,
  parent: string,
  isAttribute: boolean,
  local: string,
  expected: Option.Option<Option.Option<string>>,
  fallback: string
): string =>
  Option.isNone(expected) ? fallback : (plan.byResolved.get(lookupKey(parent, resolvedKey(isAttribute, expected.value, local))) ?? fallback);

const undeclaredPrefixIssue = (
  plan: NamespacePlan,
  parent: string,
  wire: string,
  isAttribute: boolean,
  scope: Record<string, string | undefined>,
  local: string,
  expected: Option.Option<Option.Option<string>>
): Option.Option<DecodeFailure> => {
  const colon = Option.getOrElse(String.indexOf(':')(wire), () => -1);
  if (colon === -1) return Option.none();
  const prefix = String.slice(0, colon)(wire);
  if (prefix === 'xml' || (scope[prefix] !== undefined && scope[prefix] !== '')) return Option.none();
  const fallback = isAttribute ? `${ATTRIBUTE_PREFIX}${local}` : local;
  return Option.some({
    message: `Undeclared namespace prefix "${prefix}" for ${isAttribute ? 'attribute' : 'element'} "${wire}" under "${parent === ROOT_ELEMENT ? 'root' : parent}"`,
    path: [...pathOf(parent), expectedKeyOf(plan, parent, isAttribute, local, expected, fallback)],
  });
};

/**
 * @description The strict-mode failure for a known field resolved to a namespace other than the one the plan expects for it, or `Option.none()` when
 * the field is unknown to the plan, expects no namespace and has none, or resolves to the namespace it expects.
 */
const expectedNamespaceIssue = (
  plan: NamespacePlan,
  parent: string,
  wire: string,
  isAttribute: boolean,
  uri: Option.Option<string>,
  local: string,
  expected: Option.Option<Option.Option<string>>
): Option.Option<DecodeFailure> => {
  if (Option.isNone(expected)) return Option.none();
  const expectedUri = expected.value;
  const kind = isAttribute ? 'Attribute' : 'Element';
  const path = [...pathOf(parent), expectedKeyOf(plan, parent, isAttribute, local, expected, isAttribute ? `${ATTRIBUTE_PREFIX}${local}` : local)];
  if (Option.isSome(expectedUri) && Option.getOrElse(uri, () => '') !== expectedUri.value) {
    return Option.some({ message: `${kind} "${wire}" is in ${describeUri(uri)}, expected namespace "${expectedUri.value}"`, path });
  }
  if (Option.isNone(expectedUri) && Option.isSome(uri) && uri.value !== '') {
    return Option.some({ message: `${kind} "${wire}" is in namespace "${uri.value}", expected no namespace`, path });
  }
  return Option.none();
};

const schemaKeyChecked = (
  plan: NamespacePlan,
  parent: string,
  key: string,
  scope: Record<string, string | undefined>,
  strict: boolean
): Result.Result<string, DecodeFailure> => {
  const isAttribute = isAttributeKey(key);
  const wire = localName(key);
  const { uri, local } = resolveName(wire, isAttribute, scope);
  if (strict) {
    const expected = Option.fromUndefinedOr(plan.byLocal.get(lookupKey(parent, resolvedKey(isAttribute, Option.none(), local))));
    const prefixIssue = undeclaredPrefixIssue(plan, parent, wire, isAttribute, scope, local, expected);
    if (Option.isSome(prefixIssue)) return Result.fail(prefixIssue.value);
    const expectedIssue = expectedNamespaceIssue(plan, parent, wire, isAttribute, Option.fromUndefinedOr(uri), local, expected);
    if (Option.isSome(expectedIssue)) return Result.fail(expectedIssue.value);
  }
  return Result.succeed(
    plan.byResolved.get(lookupKey(parent, resolvedKey(isAttribute, Option.fromUndefinedOr(uri), local))) ??
      (isAttribute ? `${ATTRIBUTE_PREFIX}${local}` : local)
  );
};

/**
 * @description The scope a child element resolves its own name against: the declarations it carries on itself, layered over the parent scope. An
 * element may declare the prefix it uses on the element itself, so its own name is read with those bindings in scope. A repeated element arrives as
 * an array, so the first member stands in for the run; every member describes the same element and carries the same declaration.
 *
 * @param child - The child value.
 * @param scope - The bindings in scope above the child.
 *
 * @returns The scope to resolve the child's own name with.
 */
const childScopeOf = (child: XmlValue, scope: Record<string, string | undefined>): Record<string, string | undefined> => {
  if (Array.isArray(child)) {
    // Effect's `Array.isArray` narrows the elements to `unknown`, and the members of an `XmlValue` array are `XmlValue` by construction.
    return child.length > 0 ? childScopeOf(child[0] as XmlValue, scope) : scope;
  }
  return Predicate.isObject(child) ? scopeOf(child as XmlRecord, scope) : scope;
};

/**
 * @description Character data read back as a value tree. An element the schema reads as a struct with a value field derives that field from the
 * element's character data, and the parser reduces an element with no attributes and no children to a bare string, so the string is put back under
 * the value's key for that struct to read.
 *
 * @param value - The character data the parser produced.
 * @param plan - The namespace plan.
 * @param elementPath - The path of the element the character data belongs to.
 *
 * @returns The character data, under the element's value key when it has one.
 */
const decodeText = (value: string, plan: NamespacePlan, elementPath: string): XmlValue => {
  const valueKey = plan.valueByElement.get(elementPath);
  if (valueKey === undefined) return value;
  const record: Record<string, XmlValue> = Object.create(null);
  record[valueKey] = value;
  return record;
};

/**
 * @description The written-names map for a value tree nobody parsed, which answers every lookup with no spelling.
 */
const noWrittenNames: WeakMap<object, string> = new WeakMap();

/**
 * @description The strict-mode failure for one member of a repeated element whose own declarations resolve its name to a namespace other than the one
 * the plan expects, or `Option.none()` when every member resolves as the first does. Each member is read against the declarations it carries itself,
 * so a later member that rebinds the name's prefix or default namespace to another URI (or clears it) fails instead of riding on the first member's
 * bindings.
 */
const memberNameFailure = (
  plan: NamespacePlan,
  parent: string,
  key: string,
  child: XmlValue,
  scope: Record<string, string | undefined>,
  writtenNames: WeakMap<object, string>
): Option.Option<DecodeFailure> => {
  if (!Array.isArray(child)) return Option.none();
  for (const member of child as ReadonlyArray<XmlValue>) {
    const memberScope = Predicate.isObject(member) ? scopeOf(member as XmlRecord, scope) : scope;
    // A member grouped under the run's first spelling may have been written
    // under another prefix bound to the same URI; the parser keeps each
    // record-valued element's written name, and a text-only member carries
    // no declarations of its own, so the run's spelling resolves for it.
    const written = Predicate.isObject(member) ? writtenNames.get(member) : undefined;
    const resolved = schemaKeyChecked(plan, parent, written ?? key, memberScope, true);
    if (Result.isFailure(resolved)) return Option.some(resolved.failure);
  }
  return Option.none();
};

/**
 * @description One record read back: its declarations dropped, its keys resolved to the schema's names, and its character data placed under the value
 * field. Two written names that resolve to the same schema key are never collapsed silently: a repeated attribute fails, because an attribute holds
 * one value, and repeated elements merge into the array the parser would have made of one written name repeated, leaving the schema to refuse the
 * array where it wanted a single value.
 *
 * @param record - The record to read.
 * @param plan - The namespace plan.
 * @param scope - The prefix bindings in scope above this element.
 * @param elementPath - The path of this element, or the root sentinel.
 * @param strict - Whether to verify prefixes and expected namespaces.
 *
 * @returns The record, keyed by the schema's names, or the string it collapses to.
 */
const decodeRecordChecked = (
  record: XmlRecord,
  plan: NamespacePlan,
  scope: Record<string, string | undefined>,
  elementPath: string,
  strict: boolean,
  writtenNames: WeakMap<object, string>
): Result.Result<XmlValue, DecodeFailure> => {
  const inner = scopeOf(record, scope);
  const valueKey = plan.valueByElement.get(elementPath);
  // No prototype, as in the parser: a wire name can be `__proto__`.
  const out: Record<string, XmlValue> = Object.create(null);

  for (const [key, child] of Record.toEntries(record)) {
    if (isDeclarationKey(key)) {
      continue;
    }

    if (key === TEXT_KEY) {
      out[valueKey ?? TEXT_KEY] = child;
      continue;
    }

    const read = readChild(plan, elementPath, key, child, inner, strict, writtenNames, out);
    if (Option.isSome(read)) return Result.fail(read.value);
  }

  return Result.succeed(collapseText(out));
};

/**
 * @description Reads one child of a record back: in strict mode every member of a repeated element against its own declarations, then the child's
 * name against the plan, its value decoded, and the result placed under its schema key.
 */
const readChild = (
  plan: NamespacePlan,
  elementPath: string,
  key: string,
  child: XmlValue,
  inner: Record<string, string | undefined>,
  strict: boolean,
  writtenNames: WeakMap<object, string>,
  out: Record<string, XmlValue>
): Option.Option<DecodeFailure> => {
  if (strict) {
    const memberFailure = memberNameFailure(plan, elementPath, key, child, inner, writtenNames);
    if (Option.isSome(memberFailure)) return memberFailure;
  }
  const resolved = schemaKeyChecked(plan, elementPath, key, childScopeOf(child, inner), strict);
  if (Result.isFailure(resolved)) return Option.some(resolved.failure);
  const childKey = resolved.success;
  const path = childPath(elementPath, childKey);
  const decodedResult = decodeNamesChecked(child, plan, inner, path, strict, writtenNames);
  if (Result.isFailure(decodedResult)) return Option.some(decodedResult.failure);
  return mergeDecoded(out, elementPath, key, childKey, decodedResult.success, plan.arrayKeys.has(path));
};

/**
 * @description Places one decoded child under its schema key in the record being read back, or reports the failure for a second attribute written to
 * the same key. A renamed array field wraps a single occurrence first; a repeated element under any other name merges into the array the parser would
 * have made of one written name repeated.
 */
const mergeDecoded = (
  out: Record<string, XmlValue>,
  elementPath: string,
  key: string,
  childKey: string,
  decoded: XmlValue,
  wrapAsArray: boolean
): Option.Option<DecodeFailure> => {
  const value = wrapAsArray && !Array.isArray(decoded) ? [decoded] : decoded;
  if (isAttributeKey(key)) {
    if (childKey in out) {
      return Option.some({
        message: `Duplicate attribute "${localName(key)}": the expanded name resolves to "${childKey}", which is already present on the element`,
        path: [...pathOf(elementPath), childKey],
      });
    }
    out[childKey] = value;
    return Option.none();
  }
  if (childKey in out) {
    const previous: XmlValue = out[childKey];
    const previousList: ReadonlyArray<XmlValue> = Array.isArray(previous) ? (previous as ReadonlyArray<XmlValue>) : [previous];
    const valueList: ReadonlyArray<XmlValue> = Array.isArray(value) ? (value as ReadonlyArray<XmlValue>) : [value];
    out[childKey] = [...previousList, ...valueList];
  } else {
    out[childKey] = value;
  }
  return Option.none();
};

/**
 * @description A record left holding only character data collapses back to that string, which is how a namespaced leaf stays a plain value.
 */
const collapseText = (out: Record<string, XmlValue>): XmlValue => {
  const keys = Record.keys(out);
  return keys.length === 1 && keys[0] === TEXT_KEY ? out[TEXT_KEY] : out;
};

/**
 * @description Rewrites a wire value tree back to the schema's local names, resolving every name against the declarations the document carries and
 * dropping those declarations. Character data maps to the value field of the element it belongs to. A record left holding only character data
 * collapses back to that string, which is how a namespaced leaf stays a `Schema.String`.
 *
 * @param value - The parsed wire tree.
 * @param plan - The namespace plan.
 * @param scope - The prefix bindings in scope above this element.
 * @param elementPath - The path of this element, or the root sentinel.
 *
 * @returns The value tree, keyed by the schema's names.
 */
export const decodeNames: {
  (value: XmlValue, plan: NamespacePlan, scope: Record<string, string | undefined>, elementPath: string): XmlValue;
  (plan: NamespacePlan, scope: Record<string, string | undefined>, elementPath: string): (value: XmlValue) => XmlValue;
} = Function.dual(
  // The data-first form takes four arguments, the curried form three, so the arity is the discriminator.
  4,
  (value: XmlValue, plan: NamespacePlan, scope: Record<string, string | undefined>, elementPath: string): XmlValue => {
    const checked = decodeNamesChecked(value, plan, scope, elementPath, false, noWrittenNames);
    if (Result.isFailure(checked)) throw new Error(checked.failure.message);
    return checked.success;
  }
);

/**
 * @description Rewrites a wire value tree back to the schema's local names as {@link decodeNames} does, reporting a strict-mode mismatch or a
 * duplicate expanded name as a failure message instead of throwing. In strict mode a name written with an undeclared prefix fails, and a known field
 * resolved to a namespace other than the one the plan expects fails; a field the plan leaves unconstrained still resolves by its local name. Two
 * attributes resolving to one schema key fail in either mode, because collapsing them would lose a value.
 *
 * @param value - The parsed wire tree.
 * @param plan - The namespace plan.
 * @param scope - The prefix bindings in scope above this element.
 * @param elementPath - The path of this element, or the root sentinel.
 * @param strict - Whether to verify prefixes and expected namespaces.
 * @param writtenNames - The written name of each record-valued element in the tree, as the parser kept it, for the per-member check.
 *
 * @returns The value tree, keyed by the schema's names, or the mismatch located at its schema path.
 */
export const decodeNamesChecked: {
  (
    value: XmlValue,
    plan: NamespacePlan,
    scope: Record<string, string | undefined>,
    elementPath: string,
    strict: boolean,
    writtenNames: WeakMap<object, string>
  ): Result.Result<XmlValue, DecodeFailure>;
  (
    plan: NamespacePlan,
    scope: Record<string, string | undefined>,
    elementPath: string,
    strict: boolean,
    writtenNames: WeakMap<object, string>
  ): (value: XmlValue) => Result.Result<XmlValue, DecodeFailure>;
} = Function.dual(
  // The data-first form takes six arguments, the curried form five, so the arity is the discriminator.
  6,
  (
    value: XmlValue,
    plan: NamespacePlan,
    scope: Record<string, string | undefined>,
    elementPath: string,
    strict: boolean,
    writtenNames: WeakMap<object, string>
  ): Result.Result<XmlValue, DecodeFailure> => {
    if (Array.isArray(value)) {
      const out: Array<XmlValue> = [];
      for (const member of value as ReadonlyArray<XmlValue>) {
        const decoded = decodeNamesChecked(member, plan, scope, elementPath, strict, writtenNames);
        if (Result.isFailure(decoded)) return decoded;
        out.push(decoded.success);
      }
      return Result.succeed(out);
    }
    if (Predicate.isString(value)) {
      return Result.succeed(decodeText(value, plan, elementPath));
    }
    if (!Predicate.isObject(value)) {
      return Result.succeed(value);
    }
    return decodeRecordChecked(value as XmlRecord, plan, scope, elementPath, strict, writtenNames);
  }
);

/**
 * @description A root URI with the empty binding read as no namespace, so a missing default, an empty default, and an undeclared prefix all amount to
 * the same absence.
 */
const presentUri = (uri: Option.Option<string>): Option.Option<string> => (Option.isSome(uri) && uri.value !== '' ? uri : Option.none());

/**
 * @description The strict-mode failure for a root element written with an undeclared prefix, or resolved to a namespace other than the one the schema
 * expects for its root. An annotated root expects its annotated URI however it is written (default namespace or any prefix bound to it); an
 * unannotated root expects no namespace.
 */
const rootPrefixIssue = (actualRootName: string, scope: Record<string, string | undefined>): Option.Option<DecodeFailure> => {
  const colon = Option.getOrElse(String.indexOf(':')(actualRootName), () => -1);
  if (colon === -1) return Option.none();
  const prefix = String.slice(0, colon)(actualRootName);
  if (prefix === 'xml' || (scope[prefix] !== undefined && scope[prefix] !== '')) return Option.none();
  return Option.some({ message: `Undeclared namespace prefix "${prefix}" for root element "${actualRootName}"`, path: [] });
};

const rootNamespaceMismatch = (
  plan: NamespacePlan,
  actualRootName: string,
  actual: { readonly uri: string | undefined; readonly local: string }
): Option.Option<DecodeFailure> => {
  const expected = presentUri(Option.fromUndefinedOr(plan.root?.uri));
  const found = presentUri(Option.fromUndefinedOr(actual.uri));
  if (describeUri(expected) === describeUri(found)) return Option.none();
  if (Option.isSome(expected) && Option.isNone(found)) {
    return Option.some({ message: `Root element "${actualRootName}" has no namespace, expected namespace "${expected.value}"`, path: [] });
  }
  if (Option.isSome(found)) {
    return Option.some({
      message: Option.isSome(expected)
        ? `Root element "${actualRootName}" is in namespace "${found.value}", expected namespace "${expected.value}"`
        : `Root element "${actualRootName}" is in namespace "${found.value}", expected no namespace`,
      path: [],
    });
  }
  return Option.none();
};

const rootUriIssue = (
  plan: NamespacePlan,
  actualRootName: string,
  actual: { readonly uri: string | undefined; readonly local: string },
  scope: Record<string, string | undefined>
): Option.Option<DecodeFailure> => {
  const prefixIssue = rootPrefixIssue(actualRootName, scope);
  if (Option.isSome(prefixIssue)) return prefixIssue;
  if (plan.root === undefined && plan.rootAllowsAnyNamespace) return Option.none();
  return rootNamespaceMismatch(plan, actualRootName, actual);
};

/**
 * @description Whether a document's root element is the one a codec writes: its local name against the expected root name, and its resolved URI
 * against the root namespace the schema annotates, or no namespace when it annotates none. The document's own prefix for the root does not matter,
 * only the URI it binds, and an unprefixed root resolves against the default namespace the root itself declares.
 *
 * @param plan - The namespace plan.
 * @param expectedRootName - The root name the codec writes, prefix included when the plan or the caller prefixes it.
 * @param actualRootName - The root element's name as written in the document.
 * @param actualValue - The root element's content, which carries its declarations when it is a record.
 *
 * @returns The mismatch, or `Option.none()` when the root is the expected one.
 */
export const checkRootName: {
  (plan: NamespacePlan, expectedRootName: string, actualRootName: string, actualValue: XmlValue): Option.Option<DecodeFailure>;
  (expectedRootName: string, actualRootName: string, actualValue: XmlValue): (plan: NamespacePlan) => Option.Option<DecodeFailure>;
} = Function.dual(
  // The data-first form takes four arguments, the curried form three, so the arity is the discriminator.
  4,
  (plan: NamespacePlan, expectedRootName: string, actualRootName: string, actualValue: XmlValue): Option.Option<DecodeFailure> => {
    // `Predicate.isObject` already excludes arrays, so a record root is the only object case.
    const scope: Record<string, string | undefined> = Predicate.isObject(actualValue) ? scopeOf(actualValue as XmlRecord, {}) : Object.create(null);
    const actual = resolveName(actualRootName, false, scope);
    const expectedColon = Option.getOrElse(String.indexOf(':')(expectedRootName), () => -1);
    const expectedLocal = expectedColon === -1 ? expectedRootName : String.slice(expectedColon + 1)(expectedRootName);
    if (actual.local !== expectedLocal) {
      return Option.some({ message: `Expected root element "${expectedLocal}", but found "${actualRootName}"`, path: [] });
    }
    return rootUriIssue(plan, actualRootName, actual, scope);
  }
);
