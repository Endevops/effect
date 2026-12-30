import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';

const scalarValueSchema = /*@__PURE__*/ Schema.Union([Schema.Finite, Schema.String, Schema.Boolean]);

/**
 * @description The Effect schema for a single {@link SchematronFieldIssue}, describing one field compared by a schematron rule.
 *
 * @example
 *   ```ts
 *   Schema.decodeUnknownSync(SchematronFieldIssueSchema)({ path: 'taxTotals[0].taxAmount.value', expected: 100, actual: 90 });
 *   ```;
 *
 * @see {@link SchematronFieldIssue}
 */
export const SchematronFieldIssueSchema = /*@__PURE__*/ Schema.Struct({
  path: Schema.String,
  expected: /*@__PURE__*/ Schema.NullOr(scalarValueSchema),
  actual: /*@__PURE__*/ Schema.NullOr(scalarValueSchema),
});

/**
 * @description Failure of a single schematron rule against a document.
 *
 * @example
 *   ```ts
 *   SchematronRuleError.make({
 *     id: 'PEPPOL-EN16931-R001',
 *     level: 'fatal',
 *     message: 'The document must carry a number.',
 *     fields: [{ path: 'invoiceNumber', expected: null, actual: null }],
 *   });
 *   ```;
 *
 * @see {@link SchematronValidationError}
 */
export class SchematronRuleError extends Schema.TaggedError<SchematronRuleError, { readonly brand: unique symbol }>()('SchematronRuleError', {
  id: Schema.String,
  level: /*@__PURE__*/ Schema.Literals(['fatal', 'warning']),
  message: Schema.String,
  fields: /*@__PURE__*/ Schema.Array(SchematronFieldIssueSchema).pipe(
    /*@__PURE__*/ Schema.withConstructorDefault(/*@__PURE__*/ Effect.sync(() => [])),
    /*@__PURE__*/ Schema.withDecodingDefaultKey(/*@__PURE__*/ Effect.sync(() => []))
  ),
}) {}

/**
 * @description Failure of a schematron validation run, wrapping every rule that failed.
 *
 * @example
 *   ```ts
 *   SchematronValidationError.make({ errors: [ruleError] });
 *   ```;
 *
 * @see {@link SchematronRuleError}
 */
export class SchematronValidationError extends Schema.TaggedError<SchematronValidationError, { readonly brand: unique symbol }>()(
  'SchematronValidationError',
  { errors: /*@__PURE__*/ Schema.Array(SchematronRuleError) }
) {}
