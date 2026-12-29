import type { ESTree } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

// Tooling packages from the Effect scope do not expose module barrels; their entry points are functions or values.
const NON_MODULE_PACKAGES = /*@__PURE__*/ new Set(['@effect/tsgo', '@effect/vitest']);

// The root `effect` barrel re-exports these functions from `effect/Function` rather than as modules.
const FUNCTION_MODULE = 'Function';
const ROOT_FUNCTION_EXPORTS = /*@__PURE__*/ new Set(['absurd', 'cast', 'flow', 'hole', 'identity', 'pipe']);

const packageName = (source: string): string => source.split('/').slice(0, 2).join('/');

const isEffectSource = (source: string): boolean => {
  if (source === 'effect' || source.startsWith('effect/')) return true;
  return source.startsWith('@effect/') && !NON_MODULE_PACKAGES.has(packageName(source));
};

const isBarrelSource = (source: string): boolean =>
  source === 'effect' ||
  /^effect\/(?:.+\/)?[a-z][a-z0-9]*$/u.test(source) ||
  /^@effect\/[^/]+$/u.test(source) ||
  /^@effect\/[^/]+\/(?:.+\/)?[a-z][a-z0-9]*$/u.test(source);

const importedName = (specifier: ESTree.ImportSpecifier): string | undefined =>
  specifier.imported.type === 'Identifier' ? specifier.imported.name : undefined;

const moduleInfo = (source: string, imported: string | undefined) => {
  if (imported === undefined) return undefined;

  if (isBarrelSource(source)) {
    if (source === 'effect' && ROOT_FUNCTION_EXPORTS.has(imported)) {
      return { modulePath: `effect/${FUNCTION_MODULE}`, namespaceName: FUNCTION_MODULE, fixable: false };
    }
    return { modulePath: `${source}/${imported}`, namespaceName: undefined, fixable: true };
  }

  const moduleName = source.slice(source.lastIndexOf('/') + 1);
  return { modulePath: source, namespaceName: moduleName, fixable: false };
};

const namespaceImport = (typeOnly: boolean, name: string, modulePath: string, quote: string, semicolon: string): string =>
  `import ${typeOnly ? 'type ' : ''}* as ${name} from ${quote}${modulePath}${quote}${semicolon}`;

export default /*@__PURE__*/ defineRule({
  meta: {
    type: 'suggestion',
    fixable: 'code',
    docs: { description: 'Require Effect package imports to use a namespace import from the concrete module.' },
  },
  create(context) {
    const { sourceCode } = context;
    return {
      ImportDeclaration(node) {
        const source = node.source.value;
        if (!isEffectSource(source)) return;

        const quoteText = sourceCode.getText(node.source);
        const quote = quoteText.startsWith('"') ? '"' : "'";
        const semicolon = sourceCode.getText(node).trimEnd().endsWith(';') ? ';' : '';
        const barrel = isBarrelSource(source);

        const specifiers = node.specifiers;
        const allNamed = specifiers.every(specifier => specifier.type === 'ImportSpecifier');
        const replacement = allNamed ? specifiers.map(specifier => moduleInfo(source, importedName(specifier))) : undefined;
        const canFixDeclaration =
          allNamed &&
          replacement !== undefined &&
          replacement.every(info => info?.fixable === true) &&
          specifiers.every(specifier => specifier.type === 'ImportSpecifier' && specifier.imported.type === 'Identifier');

        const fixedText = canFixDeclaration
          ? specifiers
              .map(specifier => {
                if (specifier.type !== 'ImportSpecifier') return '';
                const info = moduleInfo(source, importedName(specifier));
                const typeOnly = node.importKind === 'type' || specifier.importKind === 'type';
                return namespaceImport(typeOnly, specifier.local.name, info?.modulePath ?? source, quote, semicolon);
              })
              .join('\n')
          : undefined;

        let fixed = false;
        for (const specifier of specifiers) {
          if (specifier.type === 'ImportNamespaceSpecifier') {
            if (!barrel) continue;
            context.report({ node: specifier, message: `Do not import the barrel '${source}'. Import a concrete Effect module instead.` });
            continue;
          }

          if (specifier.type === 'ImportDefaultSpecifier') {
            context.report({
              node: specifier,
              message: `Default imports from '${source}' are not allowed. Use \`import * as <Module> from '${barrel ? `${source}/<Module>` : source}'\` instead.`,
            });
            continue;
          }

          const imported = importedName(specifier);
          const info = moduleInfo(source, imported);
          if (info === undefined) continue;
          const namespaceName = info.namespaceName ?? specifier.local.name;
          const typeOnly = node.importKind === 'type' || specifier.importKind === 'type';
          const expected = namespaceImport(typeOnly, namespaceName, info.modulePath, quote, '');
          const fix = canFixDeclaration && fixedText !== undefined && !fixed ? fixedText : undefined;
          fixed = true;
          context.report({
            node: specifier,
            message: `Use \`${expected}\` instead of importing '${imported}' from '${source}'.`,
            ...(fix === undefined ? {} : { fix: fixer => fixer.replaceText(node, fix) }),
          });
        }
      },
    };
  },
});
