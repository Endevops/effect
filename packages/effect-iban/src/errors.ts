/**
 * @description Errors and the Schema issue they carry.
 *
 * The original library returned numeric enum members in a result object. This package reports failures as Schema issues: the structured tree carries
 * every failure at once -- the path to each offending value, what was expected, and the input when the parser was asked to keep it -- so callers can
 * format, filter or inspect it instead of matching on a flat list of codes.
 */

import * as Schema from 'effect/Schema';
import * as SchemaIssue from 'effect/SchemaIssue';

/**
 * @description A Schema issue as data: the structured failure tree produced by decoding.
 */
export class Issue
  extends /*@__PURE__*/ Schema.declare<SchemaIssue.Issue>((input): input is SchemaIssue.Issue => SchemaIssue.isIssue(input), {
    title: 'SchemaIssue.Issue',
  }) {}

/**
 * @description Raised when an IBAN is parsed and is not valid. Carries the whole Schema issue tree, not only the first failure.
 */
export class InvalidIBAN
  extends /*@__PURE__*/ Schema.TaggedError<InvalidIBAN, { readonly brand: unique symbol }>()('InvalidIBAN', { input: Schema.String, issue: Issue }) {}
