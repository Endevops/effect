import type { ESTree, SourceCode } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

import { effectImportName } from './utils.ts';

// Every compiler that turns a schema into a function. The list mirrors `Schema`'s
// compiler exports; a name that is not here is not worth hoisting.
const COMPILER_METHODS = /*@__PURE__*/ new Set([
  'asserts',
  'decodeEffect',
  'decodeExit',
  'decodeOption',
  'decodePromise',
  'decodeResult',
  'decodeSync',
  'decodeUnknownEffect',
  'decodeUnknownExit',
  'decodeUnknownOption',
  'decodeUnknownPromise',
  'decodeUnknownResult',
  'decodeUnknownSync',
  'encodeEffect',
  'encodeExit',
  'encodeOption',
  'encodePromise',
  'encodeResult',
  'encodeSync',
  'encodeUnknownEffect',
  'encodeUnknownExit',
  'encodeUnknownOption',
  'encodeUnknownPromise',
  'encodeUnknownResult',
  'encodeUnknownSync',
  'is',
]);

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

const unwrap = (node: unknown): ESTree.Node | undefined => {
  let current = asNode(node);
  while (current !== undefined && isWrapper(current)) current = asNode(current.expression);
  return current;
};

const getPropertyName = (node: unknown): string | undefined => {
  const expression = unwrap(node);
  if (expression === undefined) return undefined;
  if (expression.type === 'Identifier' || expression.type === 'PrivateIdentifier') return expression.name;
  // ESTree reports every literal as `Literal`; only a string one can name a member.
  if (expression.type === 'Literal' && typeof expression.value === 'string') return expression.value;
  return undefined;
};

const isSchemaIdentifier = (node: unknown, sourceCode: SourceCode): boolean => {
  const expression = unwrap(node);
  return expression !== undefined && effectImportName(sourceCode, expression) === 'Schema';
};

// `Schema.decodeUnknownEffect(User)` -> "decodeUnknownEffect"
const getSchemaCompilerMethod = (callee: unknown, sourceCode: SourceCode): string | undefined => {
  const expression = unwrap(callee);
  if (expression === undefined || expression.type !== 'MemberExpression') return undefined;
  // The method name prunes almost every member call before the scope lookup.
  const method = getPropertyName(expression.property);
  if (method === undefined || !COMPILER_METHODS.has(method)) return undefined;
  if (!isSchemaIdentifier(expression.object, sourceCode)) return undefined;
  return method;
};

// A module-scope constant, local or namespaced (`User`, `Schemas.User`), can be hoisted
// out of the function; a lowercase parameter cannot.
const isStaticSchemaReference = (node: unknown): boolean => {
  const expression = unwrap(node);
  if (expression === undefined) return false;
  if (expression.type === 'Identifier') {
    const first = expression.name.at(0);
    return first !== undefined && first === first.toUpperCase();
  }
  return expression.type === 'MemberExpression';
};

const isNestedStaticSchemaCall = (node: unknown, sourceCode: SourceCode): boolean => {
  const expression = unwrap(node);
  if (expression === undefined || expression.type !== 'CallExpression') return false;
  const callee = unwrap(expression.callee);
  if (callee === undefined || callee.type !== 'MemberExpression') return false;
  if (!isSchemaIdentifier(callee.object, sourceCode)) return false;
  // `Schema.fromJsonString(Schema.String)` is still a schema built at the call site;
  // any other call here (`Schema.optional(x)`) is a schema built at the call site too.
  if (getPropertyName(callee.property) === 'fromJsonString') {
    return isStaticSchemaReference(expression.arguments[0]) || isNestedStaticSchemaCall(expression.arguments[0], sourceCode);
  }
  return true;
};

const messageHigh = (method: string) =>
  `Hoist Schema.${method}(...) to module scope: both the inline schema literal and the compiled function are rebuilt on every call. Move the compiled function to a module-level const.`;

const messageMedium = (method: string) =>
  `Hoist Schema.${method}(...) to module scope: the compiled function is rebuilt on every call. Move it to a module-level const.`;

export default /*@__PURE__*/ defineRule({
  meta: {
    type: 'problem',
    docs: { description: 'Disallow Schema decoder/encoder compiler calls inside function bodies; hoist them to module scope.' },
  },
  create(context) {
    const { sourceCode } = context;
    let functionDepth = 0;
    const enter = () => {
      functionDepth += 1;
    };
    const exit = () => {
      functionDepth -= 1;
    };
    return {
      FunctionDeclaration: enter,
      'FunctionDeclaration:exit': exit,
      FunctionExpression: enter,
      'FunctionExpression:exit': exit,
      ArrowFunctionExpression: enter,
      'ArrowFunctionExpression:exit': exit,
      // Only the immediately invoked form `Schema.decodeX(Schema)(input)` rebuilds the
      // compiled function per call, so the outer call is where the waste shows up.
      CallExpression(node) {
        if (functionDepth === 0) return;
        const compiled = unwrap(node.callee);
        if (compiled === undefined || compiled.type !== 'CallExpression') return;
        const method = getSchemaCompilerMethod(compiled.callee, sourceCode);
        if (method === undefined) return;
        const firstArg = compiled.arguments[0];
        const high = firstArg !== undefined && isNestedStaticSchemaCall(firstArg, sourceCode);
        if (!high && !isStaticSchemaReference(firstArg)) return;
        context.report({ node: compiled.callee, message: high ? messageHigh(method) : messageMedium(method) });
      },
    };
  },
});
