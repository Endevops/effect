/**
 * @description Unit tests for the schematron error schemas.
 */

import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import { describe, expect, it } from 'vite-plus/test';

import type { SchematronFieldIssue } from '#/schematron/types.ts';

import { SchematronFieldIssueSchema, SchematronRuleError, SchematronValidationError } from '#/schematron/errors.ts';

const decodeFieldIssue = /*@__PURE__*/ Schema.decodeEffect(SchematronFieldIssueSchema);
const decodeRuleError = /*@__PURE__*/ Schema.decodeEffect(SchematronRuleError);

describe('SchematronFieldIssueSchema', () => {
  it('decodes scalar expected and actual values', () => {
    expect(Effect.runSync(decodeFieldIssue({ path: 'a.b', expected: 1, actual: 2 }))).toEqual({ path: 'a.b', expected: 1, actual: 2 });
  });

  it('decodes null expected and actual values', () => {
    expect(Effect.runSync(decodeFieldIssue({ path: 'a', expected: null, actual: null }))).toEqual({ path: 'a', expected: null, actual: null });
  });
});

describe('SchematronRuleError', () => {
  it('defaults fields to an empty array when constructed without them', () => {
    const fields: ReadonlyArray<SchematronFieldIssue> = SchematronRuleError.make({ id: 'x', level: 'fatal', message: 'm' }).fields;
    expect(fields).toEqual([]);
  });

  it('decodes a rule error carrying fields', () => {
    const error = Effect.runSync(
      decodeRuleError({
        _tag: 'SchematronRuleError',
        fields: [{ path: 'a', expected: 1, actual: 2 }],
        id: 'PEPPOL-EN16931-R001',
        level: 'fatal',
        message: 'boom',
      })
    );
    expect(error.fields).toEqual([{ path: 'a', expected: 1, actual: 2 }]);
  });

  it('defaults fields to an empty array when the key is omitted during decoding', () => {
    const error = Effect.runSync(decodeRuleError({ _tag: 'SchematronRuleError', id: 'PEPPOL-EN16931-R001', level: 'warning', message: 'boom' }));
    expect(error.fields).toEqual([]);
  });

  it('encodes fields', () => {
    const error = SchematronRuleError.make({
      id: 'PEPPOL-EN16931-R001',
      level: 'fatal',
      message: 'boom',
      fields: [{ path: 'a', expected: 1, actual: 2 }],
    });
    const encoded = Effect.runSync(error.pipe(Schema.encodeEffect(SchematronRuleError)));
    expect(encoded).toEqual({
      _tag: 'SchematronRuleError',
      fields: [{ path: 'a', expected: 1, actual: 2 }],
      id: 'PEPPOL-EN16931-R001',
      level: 'fatal',
      message: 'boom',
    });
  });
});

describe('SchematronValidationError', () => {
  it('wraps rule errors with their fields', () => {
    const errors = [
      SchematronRuleError.make({ id: 'PEPPOL-EN16931-R001', level: 'fatal', message: 'boom', fields: [{ path: 'a', expected: null, actual: null }] }),
    ];
    const validationError = SchematronValidationError.make({ errors });
    expect(validationError.errors[0]?.fields).toEqual([{ path: 'a', expected: null, actual: null }]);
  });
});
