#!/usr/bin/env -S node
/**
 * @description Converts the Flowin OpenAPI document in `spec/openapi.json` into the Smithy model in `.generated-specs/flowin.json`.
 *
 * The OpenAPI→Smithy converter is shared with the other distilled SDKs (vendored in `vendor/distilled`); this script is only Flowin's pipeline
 * configuration. `scripts/generate.ts` compiles the model into `src/services`.
 */
import { readFileSync } from 'node:fs';
import * as path from 'node:path';

import { writeModel } from '../vendor/distilled/packages/dev/src/codegen/models.ts';
import { runOpenApiConvert } from '../vendor/distilled/packages/dev/src/codegen/openapi-cli.ts';
import { convertOpenApiToSmithy } from '../vendor/distilled/packages/dev/src/codegen/openapi.ts';
import { finalizeConvert } from '../vendor/distilled/packages/dev/src/codegen/patches.ts';

/**
 * @description Trait the generator uses to find webhook payload shapes in the webhooks model.
 */
const WEBHOOK_EVENT_TRAIT = 'com.flowin.webhookEvent';

/**
 * @description The media type Flowin serves its JSON:API documents with.
 */
const JSON_API = 'application/vnd.api+json';

/**
 * @description Flowin's outbound e-invoices are raw XML strings.
 */
const XML = 'application/xml';

/**
 * @description Renames a media type on a `content` map, so the shared converter (which reads `application/json`) sees the body.
 */
const rekey = (holder: { content?: Record<string, unknown> }, from: string, to: string) => {
  const content = holder.content;
  if (!content || content[from] === undefined || content[to] !== undefined) return;
  content[to] = content[from];
  delete content[from];
};

/**
 * @description Rewrites the media types the shared converter does not know. JSON:API documents become `application/json`; the XML request bodies (a
 * bare string schema) become a JSON payload the generator models as `body`, and a patch restores the `application/xml` content type.
 */
const normalizeMediaTypes = (spec: any) => {
  for (const pathItem of Object.values<any>(spec.paths ?? {})) {
    for (const operation of Object.values<any>(pathItem)) {
      if (typeof operation !== 'object' || operation === null) continue;
      if (operation.requestBody) {
        rekey(operation.requestBody, JSON_API, 'application/json');
        const xml = operation.requestBody.content?.[XML]?.schema;
        if (typeof xml?.type === 'string' && xml.type === 'string') rekey(operation.requestBody, XML, 'application/json');
      }
      for (const response of Object.values<any>(operation.responses ?? {})) {
        if (typeof response === 'object' && response !== null) rekey(response, JSON_API, 'application/json');
      }
    }
  }
};

const root = path.resolve(import.meta.dirname, '..');

/**
 * @description The parsed spec, captured before conversion so webhooks get converted with the same document.
 */
let webhookSource: any;

await runOpenApiConvert({
  root,
  specs: [
    {
      name: 'flowin',
      specPath: 'spec/openapi.json',
      preprocess: spec => {
        normalizeMediaTypes(spec);
        webhookSource = spec;
      },
    },
  ],
  patchesDir: 'patches',
  // Finalized below with explicit telemetry: the defaults derive span names and labels from the package name (`@endevops/effectFlowin`).
  finalize: false,
  options: { namespace: 'com.flowin.api', serviceName: 'Flowin' },
});

await finalizeConvert({
  root,
  patchesDir: 'patches',
  patchesFor: () => '',
  // API patches target the `flowin` model only; the webhook model written below has none.
  include: resource => resource === 'flowin',
  operationNaming: 'as-is',
  telemetry: { prefix: 'Flowin', system: 'flowin-api', labelNamespace: 'flowin' },
});

/**
 * @description OpenAPI's top-level `webhooks` are not `paths`, so the shared converter never sees them. Each delivery is re-keyed as a synthetic POST
 * whose request body is the webhook schema; the converter flattens that body into the operation's input, which is the payload type we keep. The
 * operations are then dropped, leaving a types-only model whose payload shapes are tagged with the event they belong to.
 */
const webhookPaths: Record<string, unknown> = {};
const webhookNames = new Map<string, string>();
for (const [event, item] of Object.entries<any>(webhookSource.webhooks ?? {})) {
  const body = item.post?.requestBody?.content?.['application/json'];
  const name = body?.schema?.$ref?.split('/').pop();
  if (typeof name !== 'string') continue;
  webhookPaths[`/webhooks/${event}`] = {
    post: { operationId: name, requestBody: { content: { 'application/json': body } }, responses: { '200': { description: 'Delivered' } } },
  };
  webhookNames.set(name, event);
}

if (webhookNames.size > 0) {
  const namespace = 'com.flowin.webhooks';
  const model = convertOpenApiToSmithy({ ...webhookSource, paths: webhookPaths }, { namespace, serviceName: 'Webhooks', skipDeprecated: false });

  // The converter capitalizes operation ids and suffixes the input with `Request`; name it `<Event>Payload` instead.
  let json = JSON.stringify(model);
  for (const name of webhookNames.keys()) {
    const payload = `${name[0]?.toUpperCase()}${name.slice(1)}`;
    json = json.replace(new RegExp(`#${payload}Request(?=["A-Z])`, 'g'), `#${payload}Payload`);
  }
  const renamed = JSON.parse(json);
  const shapes: Record<string, any> = {};
  for (const [id, shape] of Object.entries<any>(renamed.shapes)) {
    if (shape.type !== 'operation' && shape.type !== 'service') shapes[id] = shape;
  }
  for (const name of webhookNames.keys()) {
    const payload = `${name[0]?.toUpperCase()}${name.slice(1)}Payload`;
    const id = `${namespace}#${payload}`;
    const { 'smithy.api#input': _, ...traits } = shapes[id]?.traits ?? {};
    shapes[id] = { ...shapes[id], traits: { ...traits, [WEBHOOK_EVENT_TRAIT]: { event: webhookNames.get(name) } } };
  }
  // Both service modules are re-exported from the package root, so a webhook shape may not reuse a shape name from the API module.
  const apiLocalNames = new Set(
    Object.keys(JSON.parse(readFileSync(path.join(root, '.generated-specs', 'flowin.json'), 'utf8')).shapes).map(id => id.slice(id.indexOf('#') + 1))
  );
  let unique = JSON.stringify({ ...renamed, shapes });
  for (const id of Object.keys(shapes)) {
    const local = id.slice(id.indexOf('#') + 1);
    if (!apiLocalNames.has(local)) continue;
    unique = unique.replace(new RegExp(`#${local}(?=["A-Z])`, 'g'), `#${local}Webhook`);
  }
  writeModel(path.join(root, '.generated-specs', 'webhook_events.json'), JSON.parse(unique));
  console.log(`   ✅ webhook_events: ${webhookNames.size} payloads`);
}
