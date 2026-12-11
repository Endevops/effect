#!/usr/bin/env -S node
/**
 * @description Generates the Effect SDK in `src/services` from the Smithy model that `scripts/convert.ts` writes to `.generated-specs`.
 *
 * The smithy→SDK compiler and CLI pipeline are shared with the other distilled SDKs (vendored in `vendor/distilled`); this script is only Flowin's
 * provider spec: the trait vocabulary the converter emits, the union style, and the protocol/retry/error names.
 */
import type { SdkSpec } from '../vendor/distilled/packages/dev/src/codegen/generator.ts';

import { runGeneratorCli } from '../vendor/distilled/packages/dev/src/codegen/cli.ts';

const NULLABLE_TRAIT = 'com.distilled.openapi#nullable';
const ERROR_MATCHERS_TRAIT = 'com.distilled.openapi#errorMatchers';
const RAW_RESPONSE_TRAIT = 'com.distilled.openapi#rawResponse';
const WEBHOOK_EVENT_TRAIT = 'com.flowin.webhookEvent';

/**
 * @description Flowin's provider spec for the shared smithy→SDK compiler.
 */
const spec: SdkSpec = {
  nullableTrait: NULLABLE_TRAIT,
  errorMatchersTrait: ERROR_MATCHERS_TRAIT,

  extraBindings: [
    {
      // Sole member of a synthesized wrapper for bare JSON/XML document responses: as a response's only member, the response IS the payload.
      trait: RAW_RESPONSE_TRAIT,
      binding: 'rawResponse',
      pipe: 'T.RawResponse()',
      rootPipe: 'T.RawResponseRoot()',
    },
  ],

  // JSON:API `oneOf` branches (resource variants) are decoded passthrough: the TS type is the case union, the schema stays opaque.
  union: ({ name, caseTargets, tsRef }) => [
    `export type ${name} = ${caseTargets.map(tsRef).join(' | ') || 'unknown'};`,
    `export const ${name} = S.Unknown as any as S.Schema<${name}>;\n`,
  ],

  // OpenAPI field constraints survive conversion as Smithy's standard validation traits; emit a lite check for each.
  memberExtraPipes: m => {
    const constraints = { length: m.traits['smithy.api#length'], pattern: m.traits['smithy.api#pattern'], range: m.traits['smithy.api#range'] };
    return Object.values(constraints).some(value => value !== undefined)
      ? [`T.Validate(${JSON.stringify(m.tsName)}, ${JSON.stringify(constraints)})`]
      : [];
  },

  sourceNote: '.generated-specs (see scripts/convert.ts)',

  operationDecl: {
    contextType: 'FlowinOpContext',
    commonErrorType: 'FlowinOpError',
    commonErrorClasses: [],
    serviceErrors: 'FlowinServiceErrors',
    protocol: 'FlowinProtocol',
    retry: 'Retry.Retry',
  },

  // Only modules with sensitive members reference Redacted; with no common error classes the default errors import is dead weight.
  postProcess: code => {
    const out = code.replace(/import \{\s*\} from "\.\.\/errors\.ts";\n/, '');
    return out.includes('Redacted.Redacted<')
      ? out.replace(
          `import * as S from "@distilled.cloud/core/schema-lite";`,
          `import * as S from "@distilled.cloud/core/schema-lite";\nimport * as Redacted from "effect/Redacted";`
        )
      : out;
  },
};

const WEBHOOK_NAMESPACE = 'com.flowin.webhooks#';

/**
 * @description The Smithy scalars Flowin's webhooks use, as Effect `Schema`. A scalar not listed here fails the run instead of emitting a guess.
 */
const SCALAR_SCHEMAS: Record<string, string> = {
  'smithy.api#String': 'Schema.String',
  'smithy.api#Boolean': 'Schema.Boolean',
  'smithy.api#Byte': 'Schema.Number',
  'smithy.api#Short': 'Schema.Number',
  'smithy.api#Integer': 'Schema.Number',
  'smithy.api#Long': 'Schema.Number',
  'smithy.api#Float': 'Schema.Number',
  'smithy.api#Double': 'Schema.Number',
};

const enumValues = (shape: any): ReadonlyArray<string> =>
  Object.values<any>(shape.members ?? {}).map(member => JSON.stringify(member.traits?.['smithy.api#enumValue']));

const enumSchema = (shape: any): string => `Schema.Literals([${enumValues(shape).join(', ')}])`;

/**
 * @description The webhook module expressed in plain Effect `Schema`. Every structure is a class extending `Schema.Opaque`, so a decoded payload is a
 * nominal type rather than an object literal, and the enum literals are inlined where they are used.
 *
 * The shared compiler only emits distilled's bundle-friendly `schema-lite`; this model has no operations, so Flowin renders its own module instead.
 */
const renderWebhookModule = (model: any): string => {
  const shapes = model.shapes as Record<string, any>;
  const localName = (id: string): string | undefined => (id.startsWith(WEBHOOK_NAMESPACE) ? id.slice(WEBHOOK_NAMESPACE.length) : undefined);
  const documentation = (shape: any): Array<string> => {
    const doc: unknown = shape.traits?.['smithy.api#documentation'];
    return typeof doc === 'string' ? [`/** ${doc.replace(/\*\//g, '*\\/')} */`] : [];
  };

  const shapeSchema = (target: string): string => {
    const scalar = SCALAR_SCHEMAS[target];
    if (scalar !== undefined) return scalar;
    const shape = shapes[target];
    if (shape?.type === 'enum') return enumSchema(shape);
    const name = localName(target);
    if (name === undefined || shape === undefined) {
      throw new Error(`renderWebhookModule: no Effect Schema for ${target}; extend SCALAR_SCHEMAS or the emitter`);
    }
    return name;
  };

  /**
   * @description A member as Effect Schema. Two members are required even though the spec marks them optional: `type`, the enum-typed member every
   * webhook object carries, and the payload's `data`. Without them any JSON object would decode as the first event of the union.
   */
  const memberSchema = (key: string, member: any, isPayload: boolean): string => {
    const traits = member.traits ?? {};
    const base = shapeSchema(member.target);
    const value = 'com.distilled.openapi#nullable' in traits ? `Schema.NullOr(${base})` : base;
    const required = 'smithy.api#required' in traits || shapes[member.target]?.type === 'enum' || (isPayload && key === 'data');
    return required ? value : `Schema.optional(${value})`;
  };

  const renderShape = (id: string): string => {
    const shape = shapes[id];
    const name = localName(id)!;
    if (shape.type === 'enum') return [...documentation(shape), `export type ${name} = ${enumValues(shape).join(' | ')};`].join('\n');
    if (shape.type !== 'structure') {
      throw new Error(`renderWebhookModule: ${name} is a ${shape.type}; the emitter only handles structures and enums`);
    }
    const isPayload = shape.traits?.[WEBHOOK_EVENT_TRAIT] !== undefined;
    const fields = Object.entries<any>(shape.members ?? {}).map(([key, member]) => `    ${key}: ${memberSchema(key, member, isPayload)},`);
    return [...documentation(shape), `export class ${name} extends Schema.Opaque<${name}>()(`, '  Schema.Struct({', ...fields, '  })', ') {}'].join(
      '\n'
    );
  };

  // Dependency-first, so every class name a `Schema.Struct` reads is already defined.
  const declared: Array<string> = [];
  const done = new Set<string>();
  const visiting = new Set<string>();
  const visit = (id: string): void => {
    if (done.has(id) || localName(id) === undefined) return;
    if (visiting.has(id)) {
      throw new Error(`renderWebhookModule: ${localName(id)} references itself; wrap that member in Schema.suspend`);
    }
    visiting.add(id);
    for (const member of Object.values<any>(shapes[id]?.members ?? {})) visit(member.target);
    visiting.delete(id);
    done.add(id);
    declared.push(renderShape(id));
  };
  for (const id of Object.keys(shapes)) visit(id);

  const payloads = Object.entries<any>(shapes)
    .filter(([, shape]) => shape.traits?.[WEBHOOK_EVENT_TRAIT] !== undefined)
    .map(([id, shape]) => [shape.traits[WEBHOOK_EVENT_TRAIT].event as string, localName(id)!] as const)
    .sort(([a], [b]) => a.localeCompare(b));

  return [
    '// AUTO-GENERATED by scripts/generate.ts from .generated-specs (see scripts/convert.ts). Do not edit.',
    'import * as Schema from "effect/Schema";',
    '',
    ...declared.flatMap(declaration => [declaration, '']),
    // The shared compiler un-exports every `export const` schema in a module with no operations, so the union is a private const that is
    // re-exported by name; the export specifier is a root, which keeps the const alive and keeps its name.
    'const payloadSchema = Schema.Union([',
    ...payloads.map(([, name]) => `  ${name},`),
    ']);',
    '',
    'export { payloadSchema as WebhookEventSchema };',
    '',
    '/** Every event Flowin delivers to a webhook endpoint, discriminated on `data.type`. */',
    'export type WebhookEvent =',
    ...payloads.map(([, name]) => `  | ${name}`),
    ';',
    '',
    '/** Every webhook payload, keyed by its event name (the payload `data.type`). */',
    'export interface WebhookEvents {',
    ...payloads.map(([event, name]) => `  ${JSON.stringify(event)}: ${name};`),
    '}',
    '',
    '/** A Flowin webhook event name. */',
    'export type WebhookEventType = keyof WebhookEvents;',
    '',
    '/** Every webhook payload schema, keyed by its event name. */',
    'const payloadSchemas = {',
    ...payloads.map(([event, name]) => `  ${JSON.stringify(event)}: ${name},`),
    '};',
    '',
    '/** The runtime schema of an event, for decoding a delivery body. */',
    'export function webhookPayloadSchema(event: WebhookEventType) {',
    '  return payloadSchemas[event];',
    '}',
    '',
  ].join('\n');
};

/**
 * @description The webhooks model has no operations: its payload shapes, tagged with their event name, are the roots. The emitted module is Flowin's
 * own, so `postProcess` replaces the shared compiler's output wholesale.
 */
const webhookEventsSpec = (model: any): SdkSpec => ({
  ...spec,
  extraRoots: () =>
    Object.entries<any>(model.shapes)
      .filter(([, shape]) => shape.traits?.[WEBHOOK_EVENT_TRAIT] !== undefined)
      .map(([id]) => id),
  postProcess: () => renderWebhookModule(model),
});

runGeneratorCli({
  description: 'Generate the Flowin Effect SDK from the Smithy model',
  convert: () => import('./convert.ts'),
  root: `${import.meta.dirname}/..`,
  patchesDir: false,
  spec: model => (Object.values<any>(model.shapes).some(shape => shape.traits?.[WEBHOOK_EVENT_TRAIT]) ? webhookEventsSpec(model) : spec),
});
