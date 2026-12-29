import type { ESTree } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

const message = (name: string, importSource: string) =>
  `'${name}' is imported from '${importSource}' and re-exported here, so it has two entry points. Delete this export and let callers import '${name}' from '${importSource}' directly.`;

// A specifier's local name is what it points at on the exporting side. Only an
// identifier can name an import, so `export { "weird" as X }` has nothing to match.
const localName = (specifier: ESTree.ExportSpecifier): string | undefined =>
  specifier.local.type === 'Identifier' ? specifier.local.name : undefined;

export default /*@__PURE__*/ defineRule({
  meta: { type: 'suggestion', docs: { description: 'Disallow re-exporting a name the same file imports.' } },
  create(context) {
    return {
      // Imports and exports are both module-scope statements, so one pass over the
      // body sees every import regardless of where the export sits.
      Program(program) {
        const importedFrom = new Map<string, string>();
        const reExports: Array<ESTree.ExportSpecifier> = [];

        for (const statement of program.body) {
          if (statement.type === 'ImportDeclaration') {
            for (const specifier of statement.specifiers) {
              importedFrom.set(specifier.local.name, statement.source.value);
            }
          } else if (statement.type === 'ExportNamedDeclaration') {
            for (const specifier of statement.specifiers) {
              if (specifier.type === 'ExportSpecifier') reExports.push(specifier);
            }
          }
        }

        for (const specifier of reExports) {
          const name = localName(specifier);
          if (name === undefined) continue;
          const importSource = importedFrom.get(name);
          if (importSource === undefined) continue;
          context.report({ node: specifier, message: message(name, importSource) });
        }
      },
    };
  },
});
