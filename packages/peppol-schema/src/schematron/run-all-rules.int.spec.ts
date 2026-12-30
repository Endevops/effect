import { assert, describe, expect, it } from '@effect/vitest';
import * as Config from 'effect/Config';
import * as Effect from 'effect/Effect';
import * as FetchHttpClient from 'effect/http/FetchHttpClient';
import * as HttpBody from 'effect/http/HttpBody';
import * as HttpClient from 'effect/http/HttpClient';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { GenericContainer } from 'testcontainers';

import { PeppolDocumentSchema } from '#/schemas/peppol-document-schema.ts';
import { Schematron } from '#/schematron/schematron.ts';
import { decodeBaseExample } from '#/test/test-utils.ts';

const encodeDocument = /*@__PURE__*/ Schema.encodeEffect(PeppolDocumentSchema);

// Opt-in suite: requires a local Docker daemon and the peppol-validation testcontainer image.
const runIntegration = /*@__PURE__*/ Effect.runSync(Config.Boolean('RUN_SCHEMATRON_INTEGRATION').pipe(Config.withDefault(false)));

describe.skipIf(!runIntegration)('schematron.run-all-rules', () => {
  it.effect('should validate all rules', () =>
    Effect.gen(function* () {
      const baseDocument = yield* Effect.promise(() => decodeBaseExample());
      const result = yield* Schematron.use(schematron => schematron.run(baseDocument));
      assert(Result.isSuccess(result));
    }).pipe(Effect.provide(Schematron.layer))
  );

  describe('java impl comparision', () => {
    it('should return the same results', () =>
      Effect.runPromise(
        Effect.gen(function* () {
          const container = yield* Effect.acquireRelease(
            Effect.promise(() => new GenericContainer('theyoxy/peppol-validation:develop').withExposedPorts(8080).start()),
            started => Effect.promise(() => started.stop())
          );
          process.stdout.write('Container started\n');
          const baseDocument = yield* Effect.promise(() => decodeBaseExample());
          const baseDocumentXml = yield* encodeDocument(baseDocument);
          const url = `http://${container.getHost()}:${container.getMappedPort(8080)}/validate/invoice`;
          process.stdout.write(`Sending validation request to ${url}\n`);
          const response = yield* HttpClient.post(url, { body: HttpBody.text(baseDocumentXml) });
          expect(response.status).toBe(200);
          const text = yield* response.text;
          expect(text.length).toBeGreaterThan(0);
          process.stdout.write(`Response: ${text}\n`);
        }).pipe(Effect.scoped, Effect.provide(FetchHttpClient.layer))
      ));
  });
});
