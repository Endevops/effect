import type { ESTree, SourceCode } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

import { DUAL_FUNCTIONS, PIPEABLE_FUNCTIONS, PIPEABLE_MODULES } from './effect-pipeable-functions.ts';
import { effectModuleName } from './utils.ts';

type ModuleCall = {
  /**
   * @description Arguments of the call, the subject included.
   */
  readonly arguments: ReadonlyArray<ESTree.Node>;
  /**
   * @description `Array.map`, using the module's name rather than the local import alias.
   */
  readonly key: string;
  readonly module: string;
  readonly name: string;
  /**
   * @description The local spelling of the module, alias included.
   */
  readonly qualifier: string;
};

const moduleCall = (sourceCode: SourceCode, node: ESTree.CallExpression): ModuleCall | undefined => {
  const { callee } = node;
  if (callee.type !== 'MemberExpression' || callee.computed) return undefined;
  if (callee.object.type !== 'Identifier' || callee.property.type !== 'Identifier') return undefined;
  const module = effectModuleName(sourceCode, callee.object);
  if (module === undefined) return undefined;
  return {
    arguments: node.arguments,
    key: `${module}.${callee.property.name}`,
    module,
    name: callee.property.name,
    qualifier: sourceCode.getText(callee.object),
  };
};

// Whether the value is passed to `self`. A dual called with the subject and nothing else is the
// data-last form already (`Layer.provide(x)`), so there is no nesting to report. Modules whose
// values are plain arrays or strings have no `.pipe` method, so their calls cannot be chained.
const passesSubject = (info: ModuleCall) =>
  PIPEABLE_MODULES.has(info.module) && PIPEABLE_FUNCTIONS.has(info.key) && (!DUAL_FUNCTIONS.has(info.key) || info.arguments.length >= 2);

// A bare name, member chain, call or index expression can start a `.pipe()` without parentheses.
const isAddressable = (text: string) => /^[A-Za-z_$][\w$]*(?:(?:\.\w[\w$]*)|(?:\([^()]*\))|(?:\[[^[\]]*\])|(?:\?\.\w[\w$]*))*$/.test(text);

type ChainLink = { readonly call: ESTree.CallExpression; readonly info: ModuleCall };

// The chain of same-module calls whose subject is the next call, outermost first.
const readChain = (sourceCode: SourceCode, node: ESTree.CallExpression, outer: ModuleCall): Array<ChainLink> => {
  const chain: Array<ChainLink> = [{ call: node, info: outer }];
  for (let guard = 0; guard < 32; guard++) {
    const current = chain.at(-1)?.info;
    const subject = current?.arguments[0];
    if (current === undefined || subject?.type !== 'CallExpression') break;
    const info = moduleCall(sourceCode, subject);
    if (info === undefined || info.module !== outer.module) break;
    chain.push({ call: subject, info });
  }
  return chain;
};

const segment = (sourceCode: SourceCode, link: ChainLink): string | undefined => {
  const rest = link.info.arguments.slice(1).map(argument => sourceCode.getText(argument));
  const callee = `${link.info.qualifier}.${link.info.name}`;
  if (rest.length === 0) return callee;
  // A segment carrying arguments is only a function when the module exposes the data-last overload.
  if (!DUAL_FUNCTIONS.has(link.info.key)) return undefined;
  // A line comment would swallow the rest of the chain once the arguments are joined inline.
  if (rest.some(argument => argument.includes('//'))) return undefined;
  return `${callee}(${rest.join(', ')})`;
};

// `subject.pipe(Module.inner(...), Module.outer(...))`, hoisting the innermost subject out of the nest.
const pipeText = (sourceCode: SourceCode, chain: ReadonlyArray<ChainLink>, trailing: ReadonlyArray<string> = []): string | undefined => {
  const links = [...chain];
  const innermost = links.pop();
  if (innermost === undefined) return undefined;
  const subject = innermost.info.arguments[0];
  const subjectText = subject === undefined ? '' : sourceCode.getText(subject).trim();
  const hoists = DUAL_FUNCTIONS.has(innermost.info.key) && isAddressable(subjectText) && !subjectText.includes('//');
  const segments: Array<string> = [];
  if (hoists) {
    const hoisted = segment(sourceCode, innermost);
    if (hoisted === undefined) return undefined;
    segments.push(hoisted);
  }
  // The chain reads outermost first; a pipe runs from the subject outward.
  for (const link of links.reverse()) {
    const text = segment(sourceCode, link);
    if (text === undefined) return undefined;
    segments.push(text);
  }
  const head = hoists ? subjectText : sourceCode.getText(innermost.call);
  return `${head}.pipe(${[...segments, ...trailing].join(', ')})`;
};

const parentOf = (node: ESTree.Node): ESTree.Node | undefined => {
  const parent = (node as unknown as { parent?: unknown }).parent;
  if (parent === undefined || typeof parent !== 'object' || parent === null || !('type' in parent)) return undefined;
  return parent as ESTree.Node;
};

// `node.pipe(...)`, so the reported nest joins the pipe the call already ends in rather than
// starting a second chain next to it.
const trailingPipe = (node: ESTree.Node): ESTree.CallExpression | undefined => {
  const member = parentOf(node);
  if (member?.type !== 'MemberExpression' || member.object !== node || member.computed) return undefined;
  if (member.property.type !== 'Identifier' || member.property.name !== 'pipe') return undefined;
  const call = parentOf(member);
  return call?.type === 'CallExpression' && call.callee === member ? call : undefined;
};

export default defineRule({
  meta: { type: 'problem', fixable: 'code', docs: { description: 'Disallow nesting Effect module calls that read clearer as a .pipe() chain.' } },
  create(context) {
    const { sourceCode } = context;

    return {
      CallExpression(node) {
        const outer = moduleCall(sourceCode, node);
        if (outer === undefined || !passesSubject(outer)) return;
        if (outer.arguments[0]?.type !== 'CallExpression') return;

        const inner = moduleCall(sourceCode, outer.arguments[0]);
        if (inner === undefined || inner.module !== outer.module) return;

        // The nested call is already part of the chain the enclosing report rewrites.
        const parent = parentOf(node);
        if (parent?.type === 'CallExpression' && parent.arguments[0] === node) {
          const enclosingCall = moduleCall(sourceCode, parent);
          if (enclosingCall !== undefined && passesSubject(enclosingCall)) return;
        }

        const trailing = trailingPipe(node);
        const trailingArguments = trailing?.arguments.map(argument => sourceCode.getText(argument));
        // A line comment in the existing pipe would swallow the rest once everything is joined inline.
        const joins = trailingArguments !== undefined && !trailingArguments.some(argument => argument.includes('//'));
        const chain = readChain(sourceCode, node, outer);
        const fixed = pipeText(sourceCode, chain, joins ? trailingArguments : undefined);
        const suggestion = fixed === undefined ? '' : `: \`${fixed}\``;
        context.report({
          node,
          message: `\`${outer.key}\` around a nested \`${inner.key}\` reads clearer as a \`.pipe()\` chain${suggestion}.`,
          ...(fixed === undefined ? {} : { fix: fixer => fixer.replaceText(joins && trailing !== undefined ? trailing : node, fixed) }),
        });
      },
    };
  },
});
