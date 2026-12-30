/**
 * @description Unit tests for the `Schematron` service.
 */

import { assert, layer } from '@effect/vitest';
import * as Array from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { MutablePeppolDocument } from '#/schematron/mutable-document.ts';

import { SchematronValidationError } from '#/schematron/errors.ts';
import * as Schematron from '#/schematron/schematron.ts';
import { decodeBaseExample } from '#/test/test-utils.ts';

const isSchematronValidationError = /*@__PURE__*/ Schema.is(SchematronValidationError);

layer(Schematron.layer)('Schematron', it => {
  it.effect('passes on the base example', () =>
    Effect.gen(function* () {
      const document = yield* Effect.promise(() => decodeBaseExample());
      const result = yield* Schematron.Schematron.use(schematron => schematron.run(document));
      assert(Result.isSuccess(result));
    })
  );

  it.effect('collects every failed rule in ruleValidators order', () =>
    Effect.gen(function* () {
      const base = yield* Effect.promise(() => decodeBaseExample());
      const document = { ...base, customizationId: '', profileId: '' } as unknown as PeppolDocument;

      const result = yield* Schematron.Schematron.use(schematron => schematron.run(document));

      assert(Result.isFailure(result));
      assert(isSchematronValidationError(result.failure));

      const ids = Array.map(result.failure.errors, error => error.id);
      const br01 = ids.indexOf('CEN-EN16931-BR-01');
      const r001 = ids.indexOf('PEPPOL-EN16931-R001');

      assert(br01 !== -1);
      assert(r001 !== -1);
      assert(br01 < r001);
    })
  );

  it.effect('surfaces aggregate and operand fields for CEN-EN16931-BR-S-08 through the service', () =>
    Effect.gen(function* () {
      const base = yield* Effect.promise(() => decodeBaseExample());
      const document = { ...base } as unknown as PeppolDocument;
      const mutable = document as unknown as MutablePeppolDocument;
      const subtotal = mutable.taxTotals![0]!.taxSubtotals![0]!;
      mutable.taxTotals![0]!.taxSubtotals![0] = { ...subtotal, taxableAmount: { ...subtotal.taxableAmount, value: 50 } };

      const result = yield* Schematron.Schematron.use(schematron => schematron.run(document));

      assert(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert(isSchematronValidationError(result.failure));

        const error = Option.getOrUndefined(Array.findFirst(result.failure.errors, rule => rule.id === 'CEN-EN16931-BR-S-08'));
        assert(error !== undefined);
        assert(error.fields.length > 0);

        const aggregate = Option.getOrUndefined(
          Array.findFirst(error.fields, field => field.path === 'taxTotals[0].taxSubtotals[0].taxableAmount.value')
        );
        assert(aggregate !== undefined);
        assert(typeof aggregate.expected === 'number');
        assert(typeof aggregate.actual === 'number');
        assert(aggregate.expected === 1325);
        assert(aggregate.actual === 50);

        const operands = Array.filter(error.fields, field => field.expected === null);
        assert(operands.length > 0);
        assert(Array.some(operands, field => field.path === 'invoiceLines[0].lineExtensionAmount.value'));
      }
    })
  );

  it.effect('surfaces aggregate and operand fields for CEN-EN16931-BR-CO-10 through the service', () =>
    Effect.gen(function* () {
      const base = yield* Effect.promise(() => decodeBaseExample());
      const document = { ...base } as unknown as PeppolDocument;
      const mutable = document as unknown as MutablePeppolDocument;
      mutable.legalMonetaryTotal!.lineExtensionAmount = { ...mutable.legalMonetaryTotal!.lineExtensionAmount, value: 1 };

      const result = yield* Schematron.Schematron.use(schematron => schematron.run(document));

      assert(Result.isFailure(result));
      if (Result.isFailure(result)) {
        const error = Option.getOrUndefined(Array.findFirst(result.failure.errors, rule => rule.id === 'CEN-EN16931-BR-CO-10'));
        assert(error !== undefined);
        assert(error.fields.length > 0);

        const aggregate = Option.getOrUndefined(
          Array.findFirst(error.fields, field => field.path === 'legalMonetaryTotal.lineExtensionAmount.value')
        );
        assert(aggregate !== undefined);
        assert(typeof aggregate.expected === 'number');
        assert(typeof aggregate.actual === 'number');
        assert(aggregate.expected === 1300);
        assert(aggregate.actual === 1);

        const lineAmountPath = /^invoiceLines\[\d+\]\.lineExtensionAmount\.value$/;
        const operands = Array.filter(error.fields, field => field.expected === null && lineAmountPath.test(field.path));
        assert(operands.length > 0);
      }
    })
  );

  it.effect('defaults fields to an empty array when a non-calculation rule fails', () =>
    Effect.gen(function* () {
      const base = yield* Effect.promise(() => decodeBaseExample());
      const document = { ...base, customizationId: '' } as unknown as PeppolDocument;

      const result = yield* Schematron.Schematron.use(schematron => schematron.run(document));

      assert(Result.isFailure(result));
      if (Result.isFailure(result)) {
        const error = Option.getOrUndefined(Array.findFirst(result.failure.errors, rule => rule.id === 'CEN-EN16931-BR-01'));
        assert(error !== undefined);
        assert(error.fields.length === 0);
      }
    })
  );
});
