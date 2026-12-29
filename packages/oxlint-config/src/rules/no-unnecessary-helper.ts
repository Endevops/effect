import type { ESTree, Fixer, SourceCode, Variable } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

type Node = ESTree.Node;
type FunctionNode = ESTree.ArrowFunctionExpression | ESTree.Function;

type ExpressionWrapper =
  | ESTree.ChainExpression
  | ESTree.ParenthesizedExpression
  | ESTree.TSAsExpression
  | ESTree.TSInstantiationExpression
  | ESTree.TSNonNullExpression
  | ESTree.TSSatisfiesExpression
  | ESTree.TSTypeAssertion;

const isWrapper = (node: Node): node is ExpressionWrapper =>
  node.type === 'ChainExpression' ||
  node.type === 'ParenthesizedExpression' ||
  node.type === 'TSAsExpression' ||
  node.type === 'TSInstantiationExpression' ||
  node.type === 'TSNonNullExpression' ||
  node.type === 'TSSatisfiesExpression' ||
  node.type === 'TSTypeAssertion';

const asNode = (node: unknown): Node | undefined =>
  typeof node === 'object' && node !== null && 'type' in node && typeof node.type === 'string' ? (node as Node) : undefined;

const unwrap = (node: unknown): Node | undefined => {
  let current = asNode(node);
  while (current !== undefined && isWrapper(current)) current = asNode(current.expression);
  return current;
};

// The root of `a.b.c` is `a`.
const chainRoot = (node: Node): Node | undefined => {
  let current = unwrap(node);
  while (current?.type === 'MemberExpression') current = unwrap(current.object);
  return current;
};

// `user.active` and `user['active']` inline cleanly; `user[key]` does not,
// because `key` may resolve differently outside the helper.
const isPropertyChain = (node: Node): boolean => {
  let current = unwrap(node);
  while (current?.type === 'MemberExpression') {
    if (current.computed && unwrap(current.property)?.type !== 'Literal') return false;
    current = unwrap(current.object);
  }
  return current?.type === 'Identifier';
};

// Literal parameters only, in order, without defaults or rest. Any other shape
// makes moving the body to the call site unsafe.
const parameterNames = (fn: FunctionNode): Array<string> | undefined => {
  const names: Array<string> = [];
  for (const parameter of fn.params) {
    if (parameter.type !== 'Identifier') return undefined;
    names.push(parameter.name);
  }
  return names.length === 0 ? undefined : names;
};

const singleExpression = (fn: FunctionNode): Node | undefined => {
  const { body } = fn;
  if (body === null) return undefined;
  if (body.type !== 'BlockStatement') return unwrap(body);
  if (body.body.length !== 1) return undefined;
  const [statement] = body.body;
  if (statement?.type !== 'ReturnStatement') return undefined;
  return unwrap(statement.argument);
};

type Target = { call: ESTree.CallExpression; kind: 'forwarding'; text: string } | { expression: Node; kind: 'trivial'; root: Node; text: string };

// A reportable body is exactly one of:
// - a call that receives the helper's own parameters, unchanged and in order;
// - a single property access rooted at the helper's only parameter.
// Everything else (arithmetic, conditionals, literals, side effects) either
// transforms its input or defers it, and stays unreported.
const classify = (expression: Node, parameters: Array<string>, sourceCode: SourceCode): Target | undefined => {
  if (expression.type === 'CallExpression') {
    const callee = unwrap(expression.callee);
    // A `this`/`super` root resolves differently outside the helper.
    if (callee === undefined || chainRoot(callee)?.type !== 'Identifier') return undefined;
    const { arguments: args } = expression;
    if (args.length === 0 || args.length !== parameters.length) return undefined;
    const forwards = args.every((argument, index) => {
      const value = unwrap(argument);
      return value?.type === 'Identifier' && value.name === parameters[index];
    });
    if (!forwards) return undefined;
    return { call: expression, kind: 'forwarding', text: sourceCode.getText(callee) };
  }
  if (parameters.length !== 1 || !isPropertyChain(expression)) return undefined;
  const root = chainRoot(expression);
  if (root?.type !== 'Identifier' || root.name !== parameters[0]) return undefined;
  return { expression, kind: 'trivial', root, text: sourceCode.getText(expression) };
};

// Text that replaces the whole call expression. `undefined` means the rewrite
// needs a judgement the rule cannot make.
const inlineText = (target: Target, call: ESTree.CallExpression, sourceCode: SourceCode): string | undefined => {
  const { arguments: args } = call;
  // Type arguments written at the call site belong to the helper, not to the body.
  if (args.some(argument => argument.type === 'SpreadElement') || call.typeArguments != null) return undefined;
  const argTexts = args.map(argument => sourceCode.getText(argument));

  if (target.kind === 'trivial') {
    const text = sourceCode.getText(target.expression);
    const start = target.root.start - target.expression.start;
    return `${text.slice(0, start)}(${argTexts[0] ?? 'undefined'})${text.slice(target.root.end - target.expression.start)}`;
  }
  // Dropping a type argument list would silently widen the call.
  if (target.call.typeArguments != null) return undefined;
  return `${sourceCode.getText(target.call.callee)}${target.call.optional ? '?.' : ''}(${argTexts.join(', ')})`;
};

// A reference that only exports the binding is a module interface, not a use.
const isExportedReference = (identifier: { parent: { type: string } }): boolean => identifier.parent.type === 'ExportSpecifier';

const removableStatement = (statement: Node): Node | undefined => {
  if (statement.type === 'FunctionDeclaration') return statement;
  if (statement.type !== 'VariableDeclaration' || statement.declarations.length !== 1) return undefined;
  const { parent } = statement;
  if (parent.type === 'ForStatement' || parent.type === 'ForInStatement' || parent.type === 'ForOfStatement') return undefined;
  return statement;
};

export default /*@__PURE__*/ defineRule({
  meta: {
    type: 'suggestion',
    docs: { description: 'Disallow single-use helpers that only alias a property access or forward their arguments.' },
    hasSuggestions: true,
    messages: {
      forwarding:
        '`{{name}}` only forwards its arguments to `{{target}}`, so it adds indirection without adding behaviour. Inline it at its single call site.',
      trivial: '`{{name}}` only re-exposes `{{target}}`, so it adds indirection without adding behaviour. Inline it at its single call site.',
    },
  },
  create(context) {
    const { sourceCode } = context;

    const inspect = (fn: FunctionNode, statement: Node, variable: Variable) => {
      const { name } = variable;
      // Components and hooks are framework contracts, not local helpers.
      if (name.at(0) === name.at(0)?.toUpperCase() || name.startsWith('use')) return;
      // `await`/`yield` do not survive being moved to the call site.
      if (fn.async || fn.generator) return;

      const parameters = parameterNames(fn);
      if (parameters === undefined) return;
      const expression = singleExpression(fn);
      if (expression === undefined) return;
      const target = classify(expression, parameters, sourceCode);
      if (target === undefined) return;
      // A leading comment is a deliberate explanation, so the helper is intentional.
      if (sourceCode.getCommentsBefore(statement).length > 0) return;

      // A reassignable binding can be swapped at runtime, so its uses are not knowable.
      if (variable.references.some(reference => reference.isWrite() && !reference.init)) return;
      const reads = variable.references.filter(reference => reference.isReadOnly() && !isExportedReference(reference.identifier));
      if (reads.length !== 1) return;

      const [reference] = reads;
      if (reference === undefined) return;
      const call = reference.identifier.parent;
      // Only a direct call counts. Handing the helper to someone else is a
      // callback, a dependency injection boundary or a framework contract.
      if (call?.type !== 'CallExpression' || unwrap(call.callee) !== reference.identifier) return;
      // A call inside the helper is recursion, not a call site.
      if (call.start >= fn.start && call.end <= fn.end) return;
      // Arguments beyond the parameters are evaluated at the call site but never forwarded.
      if (call.arguments.length > parameters.length) return;

      const removeme = removableStatement(statement);
      const inlined = fn.typeParameters == null ? inlineText(target, call, sourceCode) : undefined;
      const suggest =
        removeme === undefined || inlined === undefined
          ? undefined
          : [
              {
                desc: `Inline \`${name}\` at its only call site.`,
                fix: (fixer: Fixer) => [fixer.remove(removeme), fixer.replaceText(call, inlined)],
              },
            ];

      context.report({ data: { name, target: target.text }, messageId: target.kind, node: fn, suggest });
    };

    return {
      FunctionDeclaration(node) {
        if (node.parent.type === 'ExportNamedDeclaration' || node.parent.type === 'ExportDefaultDeclaration') return;
        // Overload signatures describe a public contract, and removing the implementation would orphan them.
        const { parent } = node;
        if (
          (parent.type === 'Program' || parent.type === 'BlockStatement') &&
          parent.body.some(sibling => sibling.type === 'TSDeclareFunction' && sibling.id?.name === node.id?.name)
        ) {
          return;
        }
        const [variable] = sourceCode.getDeclaredVariables(node);
        if (variable === undefined) return;
        inspect(node, node, variable);
      },
      VariableDeclarator(node) {
        const statement = node.parent;
        if (statement.type !== 'VariableDeclaration' || statement.kind !== 'const') return;
        if (statement.parent.type === 'ExportNamedDeclaration') return;
        if (node.id.type !== 'Identifier') return;
        const init = unwrap(node.init);
        if (init?.type !== 'ArrowFunctionExpression' && init?.type !== 'FunctionExpression') return;
        // A named function expression is written for stack traces or as a public contract.
        if (init.type === 'FunctionExpression' && init.id !== null) return;
        const [variable] = sourceCode.getDeclaredVariables(node);
        if (variable === undefined) return;
        inspect(init, statement, variable);
      },
    };
  },
});
