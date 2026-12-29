import type { ESTree } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

type Edit = { readonly range: [number, number]; readonly text: string };

const NEWLINE_COUNT = /\n/gu;
const LEADING_WHITESPACE = /^[ \t]*(?:\r?\n[ \t]*)*/u;

const isJsdoc = (comment: ESTree.Comment): boolean => comment.type === 'Block' && comment.value.startsWith('*');

const leadingWhitespace = (text: string): string => LEADING_WHITESPACE.exec(text)?.[0] ?? '';

const newlineCount = (text: string): number => (text.match(NEWLINE_COUNT) ?? []).length;

// The comment's own line and any blank lines after it, so moving it leaves no gap behind.
const commentLineRange = (source: string, comment: ESTree.Comment): [number, number] => {
  let end = comment.end;
  const newlineAfter = source.indexOf('\n', end);
  if (newlineAfter === -1) return [comment.start, source.slice(end).trim() === '' ? source.length : end];
  if (source.slice(end, newlineAfter).trim() !== '') return [comment.start, end];
  end = newlineAfter + 1;

  while (end < source.length) {
    const nextNewline = source.indexOf('\n', end);
    const lineEnd = nextNewline === -1 ? source.length : nextNewline;
    if (source.slice(end, lineEnd).trim() !== '') break;
    end = nextNewline === -1 ? source.length : nextNewline + 1;
  }
  return [comment.start, end];
};

const fixes = (source: string, comment: ESTree.Comment, shebang: string, eol: string): Array<Edit> => {
  const text = source.slice(comment.start, comment.end);
  const atStart = comment.start === shebang.length && comment.loc.start.column === 0;

  if (atStart) {
    const whitespace = leadingWhitespace(source.slice(comment.end));
    return [{ range: [comment.end, comment.end + whitespace.length], text: `${eol}${eol}` }];
  }

  const result: Array<Edit> = [];
  const beforeDoc = source.slice(shebang.length, comment.start);
  if (beforeDoc.trim() === '') {
    result.push({ range: [shebang.length, comment.start], text: `${text}${eol}${eol}` });
  } else {
    result.push({ range: [shebang.length, shebang.length], text: `${text}${eol}${eol}` });
  }
  result.push({ range: commentLineRange(source, comment), text: '' });
  return result;
};

export default /*@__PURE__*/ defineRule({
  meta: {
    type: 'suggestion',
    fixable: 'code',
    docs: { description: 'Place a module documentation comment on the first line, after any shebang, with a blank line after it.' },
  },
  create(context) {
    const { sourceCode } = context;
    return {
      Program(program) {
        const lastImport = program.body.findLast((statement): statement is ESTree.ImportDeclaration => statement.type === 'ImportDeclaration');
        if (lastImport === undefined) return;

        const doc = sourceCode
          .getAllComments()
          .find(comment => isJsdoc(comment) && comment.start < lastImport.start && comment.loc.start.line < lastImport.loc.start.line);
        if (doc === undefined) return;

        const source = sourceCode.text;
        const shebang = /^#![^\r\n]*(?:\r?\n|$)/u.exec(source)?.[0] ?? '';
        const atStart = doc.start === shebang.length && doc.loc.start.column === 0;
        if (atStart && newlineCount(leadingWhitespace(source.slice(doc.end))) >= 2) return;

        const eol = source.includes('\r\n') ? '\r\n' : '\n';
        context.report({
          loc: doc.loc,
          message: 'Place the module documentation comment on the first line (after any shebang), with a blank line after it.',
          fix: fixer => fixes(source, doc, shebang, eol).map(edit => fixer.replaceTextRange(edit.range, edit.text)),
        });
      },
    };
  },
});
