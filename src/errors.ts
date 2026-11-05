import { Schema } from "effect"

/**
 * Raised for a single record-level problem. Every reason carries a
 * human-readable `message` as well as the location and value that caused it.
 */
export class InvalidRecordLengthError extends Schema.TaggedError<InvalidRecordLengthError>()(
  "InvalidRecordLengthError",
  {
    message: Schema.String,
    lineNumber: Schema.Int,
    length: Schema.Int,
  },
) {}

export class UnknownRecordTypeError extends Schema.TaggedError<UnknownRecordTypeError>()(
  "UnknownRecordTypeError",
  {
    message: Schema.String,
    lineNumber: Schema.Int,
    recordType: Schema.String,
  },
) {}

export class UnknownArticleCodeError extends Schema.TaggedError<UnknownArticleCodeError>()(
  "UnknownArticleCodeError",
  {
    message: Schema.String,
    lineNumber: Schema.Int,
    recordType: Schema.String,
    articleCode: Schema.String,
  },
) {}

export class UnknownAccountStructureError extends Schema.TaggedError<UnknownAccountStructureError>()(
  "UnknownAccountStructureError",
  {
    message: Schema.String,
    lineNumber: Schema.Int,
    value: Schema.String,
  },
) {}

export class InvalidFieldError extends Schema.TaggedError<InvalidFieldError>()("InvalidFieldError", {
  message: Schema.String,
  lineNumber: Schema.Int,
  recordType: Schema.String,
  field: Schema.String,
  value: Schema.String,
}) {}

export class InvalidDateError extends Schema.TaggedError<InvalidDateError>()("InvalidDateError", {
  message: Schema.String,
  lineNumber: Schema.Int,
  recordType: Schema.String,
  field: Schema.String,
  value: Schema.String,
}) {}

export class InvalidAmountError extends Schema.TaggedError<InvalidAmountError>()("InvalidAmountError", {
  message: Schema.String,
  lineNumber: Schema.Int,
  recordType: Schema.String,
  field: Schema.String,
  value: Schema.String,
}) {}

export class InvalidSignError extends Schema.TaggedError<InvalidSignError>()("InvalidSignError", {
  message: Schema.String,
  lineNumber: Schema.Int,
  recordType: Schema.String,
  field: Schema.String,
  value: Schema.String,
}) {}

export class RecordOrderError extends Schema.TaggedError<RecordOrderError>()("RecordOrderError", {
  message: Schema.String,
  lineNumber: Schema.Int,
  recordType: Schema.String,
}) {}

export class MissingRecordError extends Schema.TaggedError<MissingRecordError>()("MissingRecordError", {
  message: Schema.String,
  recordType: Schema.String,
}) {}

export class OrphanRecordError extends Schema.TaggedError<OrphanRecordError>()("OrphanRecordError", {
  message: Schema.String,
  lineNumber: Schema.Int,
  recordType: Schema.String,
  sequenceNumber: Schema.Int,
  detailNumber: Schema.Int,
}) {}

export class RecordCountMismatchError extends Schema.TaggedError<RecordCountMismatchError>()(
  "RecordCountMismatchError",
  {
    message: Schema.String,
    expected: Schema.Int,
    actual: Schema.Int,
  },
) {}

export class TotalMismatchError extends Schema.TaggedError<TotalMismatchError>()("TotalMismatchError", {
  message: Schema.String,
  kind: Schema.Literals(["debit", "credit"]),
  expected: Schema.Finite,
  actual: Schema.Finite,
}) {}

export class SchemaValidationError extends Schema.TaggedError<SchemaValidationError>()(
  "SchemaValidationError",
  {
    message: Schema.String,
  },
) {}

export class InvalidStructuredFieldError extends Schema.TaggedError<InvalidStructuredFieldError>()(
  "InvalidStructuredFieldError",
  {
    message: Schema.String,
    lineNumber: Schema.Int,
    recordType: Schema.String,
    format: Schema.String,
    field: Schema.String,
    value: Schema.String,
    expected: Schema.String,
  },
) {}

export const CodaErrorReason = Schema.Union([
  InvalidRecordLengthError,
  UnknownRecordTypeError,
  UnknownArticleCodeError,
  UnknownAccountStructureError,
  InvalidFieldError,
  InvalidDateError,
  InvalidAmountError,
  InvalidSignError,
  RecordOrderError,
  MissingRecordError,
  OrphanRecordError,
  RecordCountMismatchError,
  TotalMismatchError,
  SchemaValidationError,
  InvalidStructuredFieldError,
])

export type CodaErrorReason = typeof CodaErrorReason.Type

/**
 * Generic parsing failure. The concrete cause lives in `reason`, so callers can
 * either show `message` or match on `reason._tag` with `Effect.catchReason`.
 */
export class CodaParsingError extends Schema.TaggedError<CodaParsingError>()("CodaParsingError", {
  message: Schema.String,
  reason: CodaErrorReason,
}) {}
