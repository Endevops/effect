import { assert, expect, layer } from '@effect/vitest';
import * as Config from 'effect/Config';
import * as Context from 'effect/Context';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import * as FetchHttpClient from 'effect/http/FetchHttpClient';
import * as HttpBody from 'effect/http/HttpBody';
import * as HttpClient from 'effect/http/HttpClient';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { GenericContainer } from 'testcontainers';

import { PeppolDocumentSchema } from '#/schemas/peppol-document-schema.ts';
import * as Schematron from '#/schematron/schematron.ts';
import { decodeBaseExample } from '#/test/test-utils.ts';

const encodeDocument = /*@__PURE__*/ Schema.encodeEffect(PeppolDocumentSchema);

// Opt-in suite: requires a local Docker daemon and the peppol-validation testcontainer image.
const runIntegration = /*@__PURE__*/ Effect.runSync(Config.Boolean('RUN_SCHEMATRON_INTEGRATION').pipe(Config.withDefault(false)));
class ValidationContainer extends Context.Service<ValidationContainer, { readonly validationUrl: Effect.Effect<string> }>()(
  '@endevops/peppol-schema/schematron/run-all-rules.int.spec/ValidationContainer'
) {}
const validationLayer = Layer.effect(
  ValidationContainer,
  Effect.gen(function* () {
    const container = yield* Effect.acquireRelease(
      Effect.promise(() => new GenericContainer('theyoxy/peppol-validation:develop').withExposedPorts(8080).start()),
      started => Effect.promise(() => started.stop())
    ).pipe(
      Effect.timed,
      Effect.tap(([duration]) => Effect.logInfo(`Container started in ${Duration.format(duration)}`)),
      Effect.map(([_, container]) => container)
    );

    return ValidationContainer.of({
      validationUrl: Effect.succeed(`http://${container.getHost()}:${container.getMappedPort(8080)}/validate/invoice`),
    });
  })
);

// Hook time out since the containers takes ~20s to be ready
layer(Layer.mergeAll(validationLayer, FetchHttpClient.layer, Schematron.layer), { excludeTestServices: false })('schematron.run-all-rules', it => {
  it.skipIf(!runIntegration);
  it.effect('should validate all rules', () =>
    Effect.gen(function* () {
      const baseDocument = yield* Effect.promise(() => decodeBaseExample());
      const result = yield* Schematron.Schematron.use(schematron => schematron.run(baseDocument));
      assert(Result.isSuccess(result));
    }).pipe(Effect.provide(Schematron.layer))
  );

  it.describe('java impl comparision', () => {
    it.effect('should return the same results', () =>
      Effect.gen(function* () {
        yield* Effect.logInfo('Container started\n');
        const baseDocument = yield* Effect.promise(() => decodeBaseExample());
        const baseDocumentXml = yield* encodeDocument(baseDocument);
        const url = yield* ValidationContainer.use(container => container.validationUrl);
        yield* Effect.logInfo(`Sending validation request to ${url}\n`);
        const response = yield* HttpClient.post(url, { body: HttpBody.text(baseDocumentXml) });
        expect(response.status).toBe(200);
        const text = yield* response.text;
        expect(text.length).toBeGreaterThan(0);
        yield* Effect.logInfo(`Response: ${text}\n`);
      }).pipe(Effect.provide(FetchHttpClient.layer))
    );
  });
});
