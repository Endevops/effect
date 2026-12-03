#!/usr/bin/env -S node
/**
 * @description Converts the Flowin OpenAPI document in `spec/openapi.json` into the Smithy model in `.generated-specs/flowin.json`.
 *
 * The OpenAPI→Smithy converter is shared with the other distilled SDKs (vendored in `vendor/distilled`); this script is only Flowin's pipeline
 * configuration. `scripts/generate.ts` compiles the model into `src/services`.
 */
import * as path from 'node:path';

import { runOpenApiConvert } from '../vendor/distilled/packages/dev/src/codegen/openapi-cli.ts';
import { finalizeConvert } from '../vendor/distilled/packages/dev/src/codegen/patches.ts';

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

await runOpenApiConvert({
  root,
  specs: [{ name: 'flowin', specPath: 'spec/openapi.json', preprocess: normalizeMediaTypes }],
  patchesDir: 'patches',
  // Finalized below with explicit telemetry: the defaults derive span names and labels from the package name (`@endevops/effectFlowin`).
  finalize: false,
  options: { namespace: 'com.flowin.api', serviceName: 'Flowin' },
});

await finalizeConvert({
  root,
  patchesDir: 'patches',
  patchesFor: () => '',
  operationNaming: 'as-is',
  telemetry: { prefix: 'Flowin', system: 'flowin-api', labelNamespace: 'flowin' },
});
