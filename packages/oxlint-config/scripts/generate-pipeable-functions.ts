import { Option } from 'effect';
/**
 * @description Regenerate `src/rules/effect-pipeable-functions.ts` from the installed `effect` and `@effect/platform-node` declarations.
 *
 * Modules are enumerated from each package's own `exports` wildcard (`./*` → `./dist/*.js`): every declaration file in that directory, plus `cli/`
 * for effect. A new module in a future effect release is picked up by rerunning this script, with no table edits. Run from the package directory:
 * `pnpm generate:pipeable-functions`.
 */
import * as Fs from 'node:fs';
import * as Module from 'node:module';
import * as Path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = Path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = Path.resolve(scriptDir, '../../..');
const repoRootAnchors = [scriptDir, workspaceRoot, Path.join(workspaceRoot, 'packages/effect-flowin')];

const resolvePackageDir = (name: string): string => {
  for (const anchor of repoRootAnchors) {
    try {
      return Path.dirname(Module.createRequire(Path.join(anchor, 'package.json')).resolve(`${name}/package.json`));
    } catch {
      // Try the next anchor.
    }
  }
  throw new Error(`Cannot resolve ${name}; run pnpm install at the workspace root first`);
};

// The `self`-carrying modules: values produced by these modules expose `.pipe`, which is what
// `prefer-effect-pipe` rewrites nests into. Existing core modules, plus the cli Param/Command/Prompt
// families (Param values and Command/Prompt are pipeable) and NodeRuntime (its subject is an Effect).
const PIPEABLE_MODULES = [
  'Arbitrary',
  'Argument',
  'BigDecimal',
  'Cache',
  'Cause',
  'Channel',
  'Chunk',
  'Command',
  'ConfigProvider',
  'Context',
  'Cron',
  'DateTime',
  'Deferred',
  'Duration',
  'Effect',
  'ExecutionPlan',
  'Fiber',
  'FiberHandle',
  'FiberMap',
  'FiberSet',
  'Flag',
  'Glob',
  'Graph',
  'HashMap',
  'HashRing',
  'HashSet',
  'Layer',
  'Logger',
  'Match',
  'Metric',
  'MutableHashMap',
  'MutableHashSet',
  'MutableRef',
  'NodeRuntime',
  'Option',
  'Param',
  'Pool',
  'Prompt',
  'PubSub',
  'Rational',
  'RcMap',
  'RcRef',
  'Redacted',
  'Ref',
  'RequestResolver',
  'Resource',
  'Result',
  'Schedule',
  'Schema',
  'SchemaAST',
  'SchemaGetter',
  'SchemaTransformation',
  'ScopedCache',
  'ScopedRef',
  'SemVer',
  'SemVerRange',
  'Sink',
  'Stream',
  'SubscriptionRef',
  'SynchronizedRef',
  'Trie',
  'TxChunk',
  'TxDeferred',
  'TxHashMap',
  'TxHashSet',
  'TxPriorityQueue',
  'TxPubSub',
  'TxReentrantLock',
  'TxRef',
  'TxSemaphore',
  'TxSubscriptionRef',
];

// Subject-first functions the declaration scan cannot recognise by shape, with why each still pipes:
// - `Option.liftPredicate` / `Result.liftPredicate`: the returned function's first parameter is the
//   subject value, named `a`/`b` rather than `self`.
// - `NodeRuntime.runMain`: the subject parameter is named `effect`, not `self`.
const MANUAL_EXTRAS: ReadonlyArray<readonly [string, string]> = [
  ['Option', 'liftPredicate'],
  ['Result', 'liftPredicate'],
  ['NodeRuntime', 'runMain'],
];

const stripComments = (text: string): string => text.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/.*$/gm, '');

const scanTypeEnd = (text: string, start: number): number => {
  let brace = 0;
  let paren = 0;
  let bracket = 0;
  let angle = 0;
  for (let i = start; i < text.length; i++) {
    const c = text[i] ?? '';
    if (c === '{') brace++;
    else if (c === '}') brace--;
    else if (c === '(') paren++;
    else if (c === ')') paren--;
    else if (c === '[') bracket++;
    else if (c === ']') bracket--;
    else if (c === '<') angle++;
    else if (c === '>' && text[i - 1] !== '=' && text[i + 1] !== '=') angle--;
    else if (c === ';' && brace === 0 && paren === 0 && bracket === 0 && angle === 0) return i;
    if (angle < 0) angle = 0;
  }
  return text.length;
};

const skipGenerics = (text: string): string => {
  let i = 0;
  while (i < text.length && /\s/.test(text[i] ?? '')) i++;
  if (text[i] !== '<') return text;
  let angle = 0;
  for (; i < text.length; i++) {
    const c = text[i] ?? '';
    if (c === '<') angle++;
    else if (c === '>' && text[i - 1] !== '=') {
      angle--;
      if (angle === 0) return text.slice(i + 1);
    }
  }
  return text;
};

interface SplitOptions {
  readonly trackBraces: boolean;
}

const splitTop = (text: string, sep: string, options: SplitOptions): Array<string> => {
  const parts: Array<string> = [];
  let brace = 0;
  let paren = 0;
  let bracket = 0;
  let angle = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] ?? '';
    if (options.trackBraces && c === '{') brace++;
    else if (options.trackBraces && c === '}') brace--;
    else if (c === '(') paren++;
    else if (c === ')') paren--;
    else if (c === '[') bracket++;
    else if (c === ']') bracket--;
    else if (c === '<') angle++;
    else if (c === '>' && text[i - 1] !== '=') angle = Math.max(0, angle - 1);
    else if (c === sep && brace === 0 && paren === 0 && bracket === 0 && angle === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
};

interface ParsedSignature {
  readonly firstName: string | undefined;
  readonly firstType: string | undefined;
  readonly rest: string;
}

const parseParams = (text: string): Option.Option<ParsedSignature> => {
  const trimmed = skipGenerics(text.trim());
  if (!trimmed.startsWith('(')) return Option.none();
  let depth = 0;
  let end = -1;
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '(') depth++;
    else if (trimmed[i] === ')') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return Option.none();
  const first = splitTop(trimmed.slice(1, end), ',', { trackBraces: true })[0] ?? '';
  const match = /^\s*(?:\.\.\.)?([A-Za-z_$][\w$]*)\s*(?:\?|:|=|$)/.exec(first);
  const colon = first.indexOf(':');
  const firstType = colon < 0 ? undefined : first.slice(colon + 1).trim();
  return Option.some({ firstName: match?.[1], firstType, rest: trimmed.slice(end + 1) });
};

const unwrapParens = (text: string): string => {
  let result = text.trim();
  while (result.startsWith('(')) {
    let depth = 0;
    let end = -1;
    for (let i = 0; i < result.length; i++) {
      if (result[i] === '(') depth++;
      else if (result[i] === ')') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end !== result.length - 1) break;
    result = result.slice(1, -1).trim();
  }
  return result;
};

interface Classification {
  readonly subjectFirst: boolean;
  readonly dataLast: boolean;
}

const classify = (typeText: string, named: ReadonlyMap<string, string>, module: string, depth = 0): Classification => {
  const trimmed = unwrapParens(typeText);
  const namedMatch = /^([A-Za-z_$][\w$]*)(?:<.*>)?$/s.exec(trimmed);
  const namedBody = namedMatch === null ? undefined : named.get(namedMatch[1] ?? '');
  if (namedBody !== undefined && depth < 2) return classify(namedBody, named, module, depth + 1);
  const parts = trimmed.startsWith('(') ? splitTop(trimmed, '&', { trackBraces: true }).map(unwrapParens) : [trimmed];
  let subjectFirst = false;
  let dataLast = false;
  const visit = (chunk: string): void => {
    const parsed = Option.getOrUndefined(parseParams(chunk));
    // The cli Param family names its subject `param`/`arg` instead of `self`
    // (`Flag.optional`, `Argument.optional`, `Param.isSingle`); the module's own type as the
    // parameter type is what distinguishes those from an ordinary first argument.
    const firstTypeHead = parsed?.firstType === undefined ? undefined : /^([A-Za-z_$][\w$]*)/.exec(parsed.firstType)?.[1];
    const namedSubject = parsed?.firstName === 'self' || ((parsed?.firstName === 'param' || parsed?.firstName === 'arg') && firstTypeHead === module);
    if (namedSubject) subjectFirst = true;
    const returned = parsed === undefined ? Option.none() : parseParams(parsed.rest.trim().replace(/^:\s*/, ''));
    if (Option.isSome(returned) && returned.value.firstName === 'self') dataLast = true;
    // Nested-object overloads (`(a: A): (self: Iterable<A>) => boolean`) put the data-last return
    // after a colon the simple parse cannot reach.
    if (/:\s*\(self\s*:/.test(chunk)) dataLast = true;
  };
  for (const part of parts) {
    const objectChunks = part.startsWith('{') ? splitTop(part.slice(1, part.lastIndexOf('}')), ';', { trackBraces: true }) : [part];
    objectChunks.forEach(visit);
    splitTop(part, ';', { trackBraces: false }).forEach(visit);
  }
  return { subjectFirst, dataLast };
};

const namedInterfaces = (text: string): Map<string, string> => {
  const named = new Map<string, string>();
  for (const match of text.matchAll(/interface\s+(\w+)[^{]*\{/g)) {
    const open = text.indexOf('{', match.index);
    let depth = 0;
    let end = -1;
    for (let i = open; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end > 0 && match[1] !== undefined) named.set(match[1], text.slice(open + 1, end));
  }
  return named;
};

interface PipeableFunction {
  readonly name: string;
  readonly classification: Classification;
}

const extract = (file: string, module: string): Array<PipeableFunction> => {
  const text = stripComments(Fs.readFileSync(file, 'utf8'));
  const named = namedInterfaces(text);
  const out: Array<PipeableFunction> = [];
  const pattern = /export declare const (\w+)\s*:/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const typeStart = match.index + match[0].length;
    const typeEnd = scanTypeEnd(text, typeStart);
    const classification = classify(text.slice(typeStart, typeEnd), named, module);
    if (classification.subjectFirst || classification.dataLast) {
      out.push({ name: match[1] ?? '', classification });
    }
    pattern.lastIndex = typeEnd + 1;
  }
  return out;
};

interface ModuleFile {
  readonly module: string;
  readonly file: string;
}

// The declaration directory behind a package's `./*` exports wildcard (for example
// `"./dist/*.js"`), so the module list follows the installed package instead of a copied path.
const wildcardBaseDir = (packageDir: string): string => {
  const pkg = JSON.parse(Fs.readFileSync(Path.join(packageDir, 'package.json'), 'utf8')) as { readonly exports?: Record<string, unknown> };
  const wildcard = pkg.exports?.['./*'];
  const target = typeof wildcard === 'string' ? wildcard : './dist/*.js';
  return Path.join(packageDir, Path.dirname(target));
};

const listModules = (baseDir: string, subdir: string): Array<ModuleFile> => {
  const dir = Path.join(baseDir, subdir);
  return Fs.readdirSync(dir)
    .filter(file => file.endsWith('.d.ts') && file !== 'index.d.ts')
    .map(file => ({ file: Path.join(dir, file), module: file.replace(/\.d\.ts$/, '') }));
};

const effectDir = resolvePackageDir('effect');
const platformNodeDir = resolvePackageDir('@effect/platform-node');

const modules: Array<ModuleFile> = [
  ...listModules(wildcardBaseDir(effectDir), ''),
  ...listModules(wildcardBaseDir(effectDir), 'cli'),
  ...listModules(wildcardBaseDir(platformNodeDir), ''),
];

const pipeable = new Set<string>();
const dual = new Set<string>();
for (const { module, file } of modules) {
  for (const fn of extract(file, module)) {
    pipeable.add(`${module}.${fn.name}`);
    if (fn.classification.subjectFirst && fn.classification.dataLast) dual.add(`${module}.${fn.name}`);
  }
}
for (const [module, name] of MANUAL_EXTRAS) {
  pipeable.add(`${module}.${name}`);
  dual.add(`${module}.${name}`);
}

const renderSet = (name: string, values: ReadonlySet<string>): string => {
  const entries = [...values].sort().map(value => `  '${value}',`);
  return `export const ${name} = new Set([${entries.length === 0 ? '' : `\n${entries.join('\n')}\n`}]);`;
};

const header = `// Generated by \`scripts/generate-pipeable-functions.ts\` (run \`pnpm generate:pipeable-functions\`
// in this package) from the \`exports\` wildcard of the installed \`effect\` (core and \`cli/\`) and
// \`@effect/platform-node\` packages. Do not edit by hand; rerun the generator on an upgrade so new
// modules and functions are picked up. A function is listed when a declaration overload takes the piped
// value first (\`self\`) or returns a function taking it; \`DUAL_FUNCTIONS\` is the subset declaring both
// forms, so \`value.pipe(Module.fn(...args))\` works when the call carries arguments beyond the subject.
// \`PIPEABLE_MODULES\` are the modules whose values carry \`.pipe\`. Manual extras (subject parameters not
// named \`self\`): \`Option.liftPredicate\`, \`Result.liftPredicate\`, \`NodeRuntime.runMain\`.
`;

const output = `${header}${renderSet('PIPEABLE_MODULES', new Set(PIPEABLE_MODULES))}\n\n${renderSet('PIPEABLE_FUNCTIONS', pipeable)}\n\n${renderSet('DUAL_FUNCTIONS', dual)}\n`;

const target = Path.join(scriptDir, '../src/rules/effect-pipeable-functions.ts');
Fs.writeFileSync(target, output);
process.stdout.write(`Wrote ${target}: ${PIPEABLE_MODULES.length} modules, ${pipeable.size} pipeable functions, ${dual.size} dual functions.\n`);
