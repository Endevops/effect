import { defineRule } from '@oxlint/plugins';

import { effectAliases, getPropertyName, hasUnmaskedPii, isInsideDevGuard } from './utils.ts';

const METHODS = /*@__PURE__*/ new Set(['annotateCurrentSpan', 'annotateLogs', 'annotateLogsScoped', 'annotateSpans']);

export default /*@__PURE__*/ defineRule({
  meta: { type: 'suggestion', docs: { description: 'Warn when Effect.annotate* attaches potential PII to logs or spans.' } },
  create(context) {
    let aliases = new Set<string>();
    return {
      Program(program) {
        aliases = effectAliases(program);
      },
      CallExpression(node) {
        const { callee } = node;
        if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier') return;
        if (!aliases.has(callee.object.name)) return;
        const method = getPropertyName(callee.property);
        if (method === undefined || !METHODS.has(method)) return;
        if (isInsideDevGuard(node, context.sourceCode)) return;
        if (!hasUnmaskedPii(node.arguments)) return;
        context.report({
          node,
          message: `Effect.${method} attaches a value that may be personal data to logs or spans. Mask emails with maskEmail or drop the value.`,
        });
      },
    };
  },
});
