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

/**
 * @description The webhooks model has no operations: its payload shapes, tagged with their event name, are the roots. The module closes with a
 * `WebhookEvent` union a receiver narrows on `data.type`, and a `WebhookEvents` map from event name to payload.
 */
const webhookEventsSpec = (model: any): SdkSpec => {
  const events: Array<[event: string, name: string]> = [];
  for (const [id, shape] of Object.entries<any>(model.shapes)) {
    const meta = shape.traits?.[WEBHOOK_EVENT_TRAIT];
    if (meta) events.push([meta.event, id.slice(id.indexOf('#') + 1)]);
  }
  events.sort(([a], [b]) => a.localeCompare(b));
  const tail = [
    '',
    '/** Every event Flowin delivers to a webhook endpoint, discriminated on `data.type`. */',
    'export type WebhookEvent =',
    ...events.map(([, name]) => `  | ${name}`),
    ';',
    '',
    '/** Every webhook payload, keyed by its event name (the payload `data.type`). */',
    'export interface WebhookEvents {',
    ...events.map(([event, name]) => `  ${JSON.stringify(event)}: ${name};`),
    '}',
    '',
    '/** A Flowin webhook event name. */',
    'export type WebhookEventType = keyof WebhookEvents;',
    '',
    // Naming the payload constants is what keeps their runtime schemas: a module with no operations drops every schema nothing references.
    'const payloadSchemas = {',
    ...events.map(([event, name]) => `  ${JSON.stringify(event)}: ${name},`),
    '};',
    '',
    '/** The runtime schema of an event, for decoding a delivery body. */',
    'export function webhookPayloadSchema(event: WebhookEventType) {',
    '  return payloadSchemas[event];',
    '}',
    '',
  ].join('\n');
  return {
    ...spec,
    extraRoots: () => events.map(([, name]) => `com.flowin.webhooks#${name}`),
    postProcess: code => {
      const out = spec.postProcess!(code) + tail;
      // The generator imports the schema, protocol, trait and retry helpers every module may need; drop the ones this one never reaches.
      return out.replace(/^import (?:type )?\* as (\w+) from "[^"]+";\n/gm, (line, name: string) =>
        new RegExp(`\\b${name}\\.`).test(out) ? line : ''
      );
    },
  };
};

runGeneratorCli({
  description: 'Generate the Flowin Effect SDK from the Smithy model',
  convert: () => import('./convert.ts'),
  root: `${import.meta.dirname}/..`,
  patchesDir: false,
  spec: model => (Object.values<any>(model.shapes).some(shape => shape.traits?.[WEBHOOK_EVENT_TRAIT]) ? webhookEventsSpec(model) : spec),
});
