import type { ESTree, SourceCode } from '@oxlint/plugins';

type ExpressionWrapper =
  | ESTree.ChainExpression
  | ESTree.ParenthesizedExpression
  | ESTree.TSAsExpression
  | ESTree.TSNonNullExpression
  | ESTree.TSTypeAssertion;

const isWrapper = (node: ESTree.Node): node is ExpressionWrapper =>
  node.type === 'ChainExpression' ||
  node.type === 'ParenthesizedExpression' ||
  node.type === 'TSAsExpression' ||
  node.type === 'TSNonNullExpression' ||
  node.type === 'TSTypeAssertion';

const asNode = (node: unknown): ESTree.Node | undefined =>
  typeof node === 'object' && node !== null && 'type' in node && typeof node.type === 'string' ? (node as ESTree.Node) : undefined;

export const unwrapExpression = (node: unknown): ESTree.Node | undefined => {
  let current = asNode(node);
  while (current !== undefined && isWrapper(current)) current = asNode(current.expression);
  return current;
};

export const getPropertyName = (node: unknown): string | undefined => {
  const expression = unwrapExpression(node);
  if (expression === undefined) return undefined;
  if (expression.type === 'Identifier' || expression.type === 'PrivateIdentifier') return expression.name;
  // ESTree reports every literal as `Literal`; only a string one can name a member.
  if (expression.type === 'Literal' && typeof expression.value === 'string') return expression.value;
  return undefined;
};

export const isIdentifier = (node: ESTree.Node | undefined, name?: string): boolean =>
  node !== undefined && node.type === 'Identifier' && (name === undefined || node.name === name);

const TAG_PROPERTY = '_tag';

// The tag of a literal comparison or assertion: `'MissingKey'`, or a template with no substitutions.
export const tagLiteralValue = (node: unknown): string | undefined => {
  const expression = unwrapExpression(node);
  if (expression === undefined) return undefined;
  if (expression.type === 'Literal') return typeof expression.value === 'string' ? expression.value : undefined;
  if (expression.type !== 'TemplateLiteral' || expression.expressions.length > 0) return undefined;
  return expression.quasis[0]?.value.cooked ?? undefined;
};

// `x._tag` and `x['_tag']` name the same property; a computed identifier is a dynamic key.
export const isTagAccess = (node: unknown): boolean => {
  const expression = unwrapExpression(node);
  if (expression === undefined || expression.type !== 'MemberExpression') return false;
  if (!expression.computed) return getPropertyName(expression.property) === TAG_PROPERTY;
  const property = unwrapExpression(expression.property);
  return property !== undefined && property.type === 'Literal' && property.value === TAG_PROPERTY;
};

const EFFECT_SUBMODULE = /^effect\/(?:cli\/)?(\w+)$/;

// Resolve the identifier to the binding it reads, so `import { Predicate as P }` is
// caught and a parameter or local named `Predicate` is not. Comparing names confuses both.
// Local names bound to the `Effect` export, so an unrelated `Effect` is not reported.
// A namespace import from `effect/Effect` binds the module itself, so its local name counts too.
export const effectAliases = (program: ESTree.Program): Set<string> => {
  const aliases = new Set<string>();
  for (const statement of program.body) {
    if (statement.type !== 'ImportDeclaration') continue;
    const source = statement.source.value;
    if (source !== 'effect' && source !== 'effect/Effect') continue;
    for (const specifier of statement.specifiers) {
      if (specifier.type === 'ImportNamespaceSpecifier') {
        aliases.add(specifier.local.name);
        continue;
      }
      if (source !== 'effect' || specifier.type !== 'ImportSpecifier') continue;
      const imported = specifier.imported.type === 'Identifier' ? specifier.imported.name : specifier.imported.value;
      if (imported === 'Effect') aliases.add(specifier.local.name);
    }
  }
  return aliases;
};

// Complete names that can carry personal data when handed to a logger. Kept broad on purpose:
// these rules are warnings, and a reviewer should see a finding rather than miss a renamed value.
const PII_NAMES = /*@__PURE__*/ new Set([
  'address',
  'bankAccount',
  'birthDate',
  'city',
  'distinctId',
  'email',
  'emailAddress',
  'firstName',
  'fullName',
  'iban',
  'ipAddress',
  'lastName',
  'mobile',
  'name',
  'password',
  'phone',
  'query',
  'recipient',
  'secret',
  'sessionId',
  'street',
  'subject',
  'token',
  'userAgent',
  'userData',
  'vat',
  'vatNumber',
  'zipCode',
]);

const isMaskCall = (node: ESTree.Node): boolean => {
  if (node.type !== 'CallExpression') return false;
  const callee = unwrapExpression(node.callee);
  if (callee?.type === 'Identifier') return callee.name === 'maskEmail';
  return callee?.type === 'MemberExpression' && getPropertyName(callee.property) === 'maskEmail';
};

const containsMaskCall = (value: unknown, seen: WeakSet<object>): boolean => {
  const node = asNode(value);
  if (node === undefined || seen.has(node)) return false;
  seen.add(node);
  if (isMaskCall(node)) return true;
  for (const [key, child] of Object.entries(node)) {
    if (key === 'parent' || key === 'loc' || key === 'range') continue;
    if (Array.isArray(child)) {
      if (child.some(item => containsMaskCall(item, seen))) return true;
    } else if (typeof child === 'object' && child !== null && containsMaskCall(child, seen)) {
      return true;
    }
  }
  return false;
};

// Walk values rather than their source text, so only exact property and variable names count.
// A `maskEmail(...)` call hides the whole subtree below it.
const collectPiiNames = (value: unknown, found: Set<string>, seen: WeakSet<object>): void => {
  const node = asNode(value);
  if (node === undefined || seen.has(node)) return;
  seen.add(node);
  if (isMaskCall(node)) return;

  if (node.type === 'Identifier') {
    if (PII_NAMES.has(node.name)) found.add(node.name);
    return;
  }
  if (node.type === 'MemberExpression') {
    const property = getPropertyName(node.property);
    if (property !== undefined && PII_NAMES.has(property)) found.add(property);
    collectPiiNames(node.object, found, seen);
    return;
  }
  if (node.type === 'Property') {
    const key = getPropertyName(node.key);
    if (key !== undefined && PII_NAMES.has(key) && !containsMaskCall(node.value, new WeakSet<object>())) found.add(key);
    collectPiiNames(node.value, found, seen);
    return;
  }

  for (const [key, child] of Object.entries(node)) {
    if (key === 'parent' || key === 'loc' || key === 'range') continue;
    if (Array.isArray(child)) child.forEach(item => collectPiiNames(item, found, seen));
    else if (typeof child === 'object' && child !== null) collectPiiNames(child, found, seen);
  }
};

export const hasUnmaskedPii = (args: ReadonlyArray<unknown>): boolean => {
  const found = new Set<string>();
  const seen = new WeakSet<object>();
  for (const arg of args) collectPiiNames(arg, found, seen);
  return found.size > 0;
};

// Only a direct DEV check and conjunctions containing one are known to be development-only.
// `!DEV`, `DEV || enabled`, `DEV === false` and other conditions can all be true in production.
const requiresDev = (value: unknown, sourceCode: SourceCode): boolean => {
  const node = unwrapExpression(value);
  if (node === undefined) return false;
  if (node.type === 'LogicalExpression' && node.operator === '&&') return requiresDev(node.left, sourceCode) || requiresDev(node.right, sourceCode);
  return node.type === 'MemberExpression' && sourceCode.getText(node) === 'import.meta.env.DEV';
};

const isInConsequent = (node: ESTree.Node, ifNode: ESTree.Node): boolean => {
  const branches = ifNode as unknown as { consequent?: unknown; alternate?: unknown };
  let current: ESTree.Node | undefined = node;
  while (current !== undefined && current !== ifNode) {
    if (current === asNode(branches.consequent)) return true;
    if (current === asNode(branches.alternate)) return false;
    current = asNode((current as { parent?: unknown }).parent);
  }
  return false;
};

// Only the consequent of a DEV-only `if` is stripped from production bundles. The `else`
// branch and conditions that can be true in production are still reported.
export const isInsideDevGuard = (node: ESTree.Node, sourceCode: SourceCode): boolean => {
  const seen = new WeakSet<object>();
  let parent = asNode((node as { parent?: unknown }).parent);
  while (parent !== undefined && !seen.has(parent)) {
    seen.add(parent);
    if (parent.type === 'IfStatement' && requiresDev(parent.test, sourceCode) && isInConsequent(node, parent)) return true;
    parent = asNode((parent as { parent?: unknown }).parent);
  }
  return false;
};

const PLATFORM_NODE_SUBMODULE = /^@effect\/platform-node\/(\w+)$/;

const NAMED_IMPORT_SOURCES = /*@__PURE__*/ new Set(['effect', 'effect/cli', '@effect/platform-node']);

// The canonical Effect module an identifier is imported from, so `import { Array as Arr }` resolves
// to `Array` and a local shadowing the name does not. Reaching into the binding rather than the
// spelling keeps aliases and scope in one place.
export const effectModuleName = (sourceCode: SourceCode, identifier: ESTree.Node): string | undefined => {
  const scope = sourceCode.getScope(identifier);
  const variable = scope.references.find(reference => reference.identifier === identifier)?.resolved;
  const definition = variable?.defs[0];
  if (definition?.type !== 'ImportBinding' || definition.parent?.type !== 'ImportDeclaration') return undefined;
  const { source } = definition.parent;
  if (definition.node.type === 'ImportNamespaceSpecifier') {
    return EFFECT_SUBMODULE.exec(source.value)?.[1] ?? PLATFORM_NODE_SUBMODULE.exec(source.value)?.[1];
  }
  if (definition.node.type !== 'ImportSpecifier' || !NAMED_IMPORT_SOURCES.has(source.value)) return undefined;
  const { imported } = definition.node;
  return imported.type === 'Literal' ? imported.value : imported.name;
};

export const effectImportName = (sourceCode: SourceCode, identifier: ESTree.Node): string | undefined => {
  const scope = sourceCode.getScope(identifier);
  const variable = scope.references.find(reference => reference.identifier === identifier)?.resolved;
  const definition = variable?.defs[0];
  if (definition?.type !== 'ImportBinding' || definition.parent?.type !== 'ImportDeclaration') return undefined;
  // A namespace import names the module itself: `import * as Schema from 'effect/Schema'` is `Schema`.
  if (definition.node.type === 'ImportNamespaceSpecifier') {
    return EFFECT_SUBMODULE.exec(definition.parent.source.value)?.[1];
  }
  if (definition.parent.source.value !== 'effect' || definition.node.type !== 'ImportSpecifier') return undefined;
  const { imported } = definition.node;
  return imported.type === 'Literal' ? imported.value : imported.name;
};
