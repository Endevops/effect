import { defineRule } from '@oxlint/plugins';

import { getPropertyName, isIdentifier, isTagAccess, tagLiteralValue, unwrapExpression } from './utils.ts';

// Only the tag equality matchers are reported: `toBeInstanceOf`, `toBeDefined` and the rest
// assert something the tag alone cannot express as a `Predicate.isTagged` guard.
const MATCHERS = /*@__PURE__*/ new Set(['toBe', 'toEqual', 'toStrictEqual']);

const message = (tag: string) =>
  `\`_tag\` asserted through a matcher. Hoist \`const isTagged = Predicate.isTagged('${tag}')\` and call \`assert(isTagged(value))\` instead.`;

// `result.failure.reason._tag`, or the `Result.isFailure(result) && result.failure.reason._tag`
// shape that guards the access.
const assertsTag = (node: unknown): boolean => {
  const expression = unwrapExpression(node);
  if (expression === undefined) return false;
  if (isTagAccess(expression)) return true;
  return expression.type === 'LogicalExpression' && (isTagAccess(expression.left) || isTagAccess(expression.right));
};

export default /*@__PURE__*/ defineRule({
  meta: {
    type: 'problem',
    docs: { description: 'Disallow asserting `_tag` through an `expect` matcher; use a hoisted `Predicate.isTagged` with `assert`.' },
  },
  create(context) {
    return {
      // Anchored on `expect(...)` so the matcher chain is read from the callee outward.
      CallExpression(node) {
        if (!isIdentifier(unwrapExpression(node.callee), 'expect')) return;
        // `expect(value)` takes the asserted value first and an optional message second.
        if (!assertsTag(node.arguments[0])) return;
        const matcher = unwrapExpression(node.parent);
        if (matcher === undefined || matcher.type !== 'MemberExpression') return;
        const name = getPropertyName(matcher.property);
        if (name === undefined || !MATCHERS.has(name)) return;
        const matcherCall = unwrapExpression(matcher.parent);
        if (matcherCall === undefined || matcherCall.type !== 'CallExpression') return;
        const tag = tagLiteralValue(matcherCall.arguments[0]);
        if (tag === undefined) return;
        context.report({ message: message(tag), node: matcherCall });
      },
    };
  },
});
