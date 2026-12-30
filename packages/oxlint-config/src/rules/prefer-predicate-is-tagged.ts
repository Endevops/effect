import type { ESTree } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

import { effectImportName, getPropertyName, isTagAccess, tagLiteralValue, unwrapExpression } from './utils.ts';

const PREDICATE_NAME = 'Predicate';
const PREDICATE_METHOD = 'isTagged';

const COMPARISON_OPERATORS = /*@__PURE__*/ new Set(['==', '===', '!=', '!==']);

const FUNCTION_TYPES = /*@__PURE__*/ new Set(['ArrowFunctionExpression', 'FunctionDeclaration', 'FunctionExpression']);

// A parent chain that reaches `Program` without entering a function runs once, not per call.
const atModuleScope = ({ parent }: { parent: ESTree.CallExpression['parent'] }) => {
  for (let current = parent; current.type !== 'Program'; current = current.parent) {
    if (FUNCTION_TYPES.has(current.type)) return false;
  }
  return true;
};

const comparisonMessage = (tag: string) =>
  `Comparing \`_tag\` to '${tag}'. Hoist \`const isTagged = Predicate.isTagged('${tag}')\` to module scope and call \`isTagged(value)\` here.`;

const inlineMessage = (tag: string) =>
  `\`Predicate.isTagged('${tag}')\` builds a new predicate on every call. Hoist \`const isTagged = Predicate.isTagged('${tag}')\` to module scope and reuse it.`;

export default /*@__PURE__*/ defineRule({
  meta: { type: 'problem', docs: { description: 'Disallow `_tag` comparisons and inline `Predicate.isTagged` calls; hoist the predicate instead.' } },
  create(context) {
    const isPredicate = (node: unknown): boolean => {
      const identifier = unwrapExpression(node);
      return identifier !== undefined && effectImportName(context.sourceCode, identifier) === PREDICATE_NAME;
    };
    return {
      BinaryExpression(node) {
        if (!COMPARISON_OPERATORS.has(node.operator)) return;
        const tag = isTagAccess(node.left) ? tagLiteralValue(node.right) : isTagAccess(node.right) ? tagLiteralValue(node.left) : undefined;
        if (tag === undefined) return;
        context.report({ message: comparisonMessage(tag), node });
      },
      CallExpression(node) {
        const callee = unwrapExpression(node.callee);
        if (callee === undefined || callee.type !== 'MemberExpression') return;
        // The name check prunes almost every member call before the scope lookup.
        if (getPropertyName(callee.property) !== PREDICATE_METHOD) return;
        if (!isPredicate(callee.object)) return;
        // Only the curried `isTagged('Tag')` can be hoisted; the two-argument form needs its value.
        if (node.arguments.length !== 1) return;
        const tag = tagLiteralValue(node.arguments[0]);
        if (tag === undefined || atModuleScope(node)) return;
        context.report({ message: inlineMessage(tag), node: callee });
      },
    };
  },
});
