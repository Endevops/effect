import type { ESTree } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

type FunctionLike = ESTree.Node & { readonly params: ReadonlyArray<ESTree.ParamPattern>; readonly returnType?: ESTree.TSTypeAnnotation | null };

// `(A | null)` reads as a union even though the parentheses make it one node.
const unwrap = (type: ESTree.TSType): ESTree.TSType => (type.type === 'TSParenthesizedType' ? unwrap(type.typeAnnotation) : type);

// Which nullish keyword the union carries, if any. A union that mixes `null` and
// `undefined` is one finding, not two.
const nullish = (annotation: ESTree.TSTypeAnnotation | null | undefined): string | undefined => {
  if (annotation === null || annotation === undefined) return undefined;
  const type = unwrap(annotation.typeAnnotation);
  if (type.type !== 'TSUnionType') return undefined;
  const members = new Set(
    type.types.map(unwrap).flatMap(member => (member.type === 'TSNullKeyword' || member.type === 'TSUndefinedKeyword' ? [member.type] : []))
  );
  if (members.size === 0) return undefined;
  if (members.size === 2) return 'null | undefined';
  return members.has('TSNullKeyword') ? 'null' : 'undefined';
};

const message = (position: 'parameter' | 'return', kind: string) =>
  position === 'return'
    ? `Return type includes \`${kind}\`. Return an \`Option<T>\` instead, so the absence is part of the type rather than a second value every caller must check.`
    : `Parameter accepts \`${kind}\`. Take an \`Option<T>\` instead, so the absence is part of the type rather than a second value every caller must check.`;

export default /*@__PURE__*/ defineRule({
  meta: {
    type: 'suggestion',
    docs: { description: 'Disallow `T | null` and `T | undefined` in function parameters and return types; use `Option<T>`.' },
  },
  create(context) {
    const report = (node: ESTree.Node, position: 'parameter' | 'return', kind: string) => {
      context.report({ message: message(position, kind), node });
    };

    const check = (node: FunctionLike) => {
      const returnKind = nullish(node.returnType);
      if (returnKind !== undefined) report(node.returnType!.typeAnnotation, 'return', returnKind);

      for (const parameter of node.params) {
        const property = parameter.type === 'TSParameterProperty' ? parameter.parameter : parameter;
        const pattern = property.type === 'AssignmentPattern' ? property.left : property;
        const kind = nullish(pattern.typeAnnotation);
        if (kind !== undefined) report(pattern.typeAnnotation!.typeAnnotation, 'parameter', kind);
      }
    };

    return {
      ArrowFunctionExpression: check,
      FunctionDeclaration: check,
      FunctionExpression: check,
      TSCallSignatureDeclaration: check,
      TSConstructSignatureDeclaration: check,
      TSConstructorType: check,
      TSDeclareFunction: check,
      TSEmptyBodyFunctionExpression: check,
      TSFunctionType: check,
      TSMethodSignature: check,
    };
  },
});
