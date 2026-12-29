import type { ESTree } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

// Effect v4 combinators whose first parameter is a callback, taken from the
// installed `effect` declarations. Combinators that also accept an Effect, a
// Filter, or an iterable in that position are left out (`tap`, `andThen`,
// `forEach`, `filterMap`, ...): a bare identifier there is not necessarily a
// function, so reporting it would be a guess.
const COMBINATORS = /*@__PURE__*/ new Set([
  'catchCause',
  'catchCauseIf',
  'catchDefect',
  'catchEager',
  'catchIf',
  'filterOrElse',
  'filterOrFail',
  'flatMap',
  'flatMapEager',
  'map',
  'mapEager',
  'mapError',
  'mapErrorEager',
  'onError',
  'onErrorIf',
  'onExit',
  'onExitIf',
  'onInterrupt',
  'orElseSucceed',
  'tapCause',
  'tapCauseIf',
  'tapDefect',
  'tapError',
]);

const message = (method: string) =>
  `Effect.${method} is called with a bare function reference, which hides the stack frame, can erase generics and weakens type inference. Pass an arrow function instead: Effect.${method}(a => fn(a)).`;

const unwrap = (node: ESTree.Node): ESTree.Node => (node.type === 'ParenthesizedExpression' ? unwrap(node.expression) : node);

// A reference this rule can safely wrap in an arrow: a name or a dot access. A
// computed key is skipped because the arrow would read it again on every call.
const isFunctionReference = (node: ESTree.Node): boolean => {
  if (node.type === 'Identifier') return true;
  if (node.type === 'ChainExpression') return isFunctionReference(node.expression);
  if (node.type !== 'MemberExpression') return false;
  if (node.property.type === 'Identifier') return true;
  return node.property.type === 'Literal' && typeof node.property.value === 'string';
};

const isEffectModule = (source: string) => source === 'effect' || source === 'effect/Effect';

export default /*@__PURE__*/ defineRule({
  meta: { type: 'problem', fixable: 'code', docs: { description: 'Disallow tacit usage of Effect combinators such as Effect.map(fn).' } },
  create(context) {
    // Local names bound to the `Effect` export, so an unrelated `Effect` is not reported.
    const aliases = new Set<string>();

    return {
      Program(program) {
        for (const statement of program.body) {
          if (statement.type !== 'ImportDeclaration' || !isEffectModule(statement.source.value)) continue;
          for (const specifier of statement.specifiers) {
            if (specifier.type === 'ImportNamespaceSpecifier') {
              aliases.add(specifier.local.name);
              continue;
            }
            if (specifier.type !== 'ImportSpecifier') continue;
            if (specifier.imported.type !== 'Identifier' || specifier.imported.name !== 'Effect') continue;
            aliases.add(specifier.local.name);
          }
        }
      },
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type !== 'MemberExpression') return;
        if (callee.object.type !== 'Identifier' || !aliases.has(callee.object.name)) return;
        const method = callee.property.type === 'Identifier' ? callee.property.name : undefined;
        if (method === undefined || !COMBINATORS.has(method)) return;
        const first = node.arguments.at(0);
        if (first === undefined) return;
        // A data-first call (`Effect.flatMap(effect, fn)`) passes the effect, not a callback,
        // as its first argument. Only the single-argument data-last form has a callback there.
        if (node.arguments.length !== 1) return;
        const reference = unwrap(first);
        if (!isFunctionReference(reference)) return;
        context.report({
          node: reference,
          message: message(method),
          fix: fixer => fixer.replaceText(reference, `a => ${context.sourceCode.getText(reference)}(a)`),
        });
      },
    };
  },
});
