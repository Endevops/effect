// fallow-ignore-file duplicate-export -- the generated per-status classes share these names by design.
/**
 * @description Flowin-specific error types.
 *
 * Re-exports the common HTTP errors from core and adds the errors nothing else matches. Note that the generated service module additionally defines
 * its own per-status matcher classes (`BadRequest`, `NotFound`, ...) for the statuses each operation declares; those share `_tag`s with the core
 * classes here, so `catchTag` works against either.
 */
export {
  BadGateway,
  BadRequest,
  Conflict,
  ConfigError,
  Forbidden,
  GatewayTimeout,
  InternalServerError,
  Locked,
  NotFound,
  ServiceUnavailable,
  TooManyRequests,
  Unauthorized,
  UnprocessableEntity,
  HTTP_STATUS_MAP,
  DEFAULT_ERRORS,
} from '@distilled.cloud/core/errors';
export type { DefaultErrors } from '@distilled.cloud/core/errors';

import * as Category from '@distilled.cloud/core/category';
import { API_ERRORS, UnknownErrorFields } from '@distilled.cloud/core/errors';
import * as Schema from '@distilled.cloud/core/schema-lite-typed';
import * as ErrorReporter from 'effect/ErrorReporter';

/**
 * @description Unknown Flowin error -- returned when a failure matches neither a per-operation typed error nor an HTTP-status class.
 */
export class UnknownFlowinError extends /*@__PURE__*/ Schema.TaggedError<UnknownFlowinError>()('UnknownFlowinError', UnknownErrorFields) {}

/**
 * @description Raised when a 2xx body does not match the operation's output schema.
 */
export class FlowinParseError
  extends /*@__PURE__*/ Schema.TaggedError<FlowinParseError>()('FlowinParseError', { body: Schema.Unknown, cause: Schema.Unknown }).pipe(
    Category.withParseError
  ) {}

/**
 * @description A token request against Flowin's OAuth2 endpoint failed.
 */
export class TokenRequestFailed
  extends /*@__PURE__*/ Schema.TaggedError<TokenRequestFailed>()('TokenRequestFailed', {
    message: Schema.String,
    status: /*@__PURE__*/ Schema.optional(Schema.Number),
    code: /*@__PURE__*/ Schema.optional(Schema.String),
  }).pipe(Category.withAuthError)
{
  override readonly [ErrorReporter.attributes] = { status: this.status, code: this.code };
}

/**
 * @description A webhook delivery failed signature verification, or its signing keys could not be fetched.
 */
export class FlowinWebhookSignatureError
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSignatureError>()('FlowinWebhookSignatureError', {
    message: Schema.String,
    cause: /*@__PURE__*/ Schema.optional(Schema.Unknown),
  }).pipe(Category.withAuthError) {}

/**
 * @description A verified webhook body is not a JSON object with a string `data.type`.
 */
export class FlowinWebhookPayloadParseError
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookPayloadParseError>()('FlowinWebhookPayloadParseError', {
    message: Schema.String,
    cause: /*@__PURE__*/ Schema.optional(Schema.Unknown),
  }).pipe(Category.withParseError) {}

/**
 * @description The errors declared on the Flowin service: any operation can return them, and every generated operation lists them as its
 * `serviceErrors`.
 */
export const FlowinServiceErrors = API_ERRORS;
export type FlowinServiceError = InstanceType<(typeof FlowinServiceErrors)[number]>;
