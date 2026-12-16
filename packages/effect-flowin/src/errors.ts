/**
 * @description Flowin-specific error types.
 *
 * Re-exports the common HTTP errors from core and adds the errors nothing else matches. Note that the generated service module additionally defines
 * its own per-status matcher classes (`BadRequest`, `NotFound`, ...) for the statuses each operation declares; those share `_tag`s with the core
 * classes here, so `catchTag` works against either.
 */

// fallow-ignore-file duplicate-export -- the generated per-status classes share these names by design.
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
 * @description The token request never reached Flowin: the transport failed before a response arrived.
 */
export class FlowinTokenRequestNetworkError
  extends /*@__PURE__*/ Schema.TaggedError<FlowinTokenRequestNetworkError>()('FlowinTokenRequestNetworkError', {
    message: Schema.String,
    cause: Schema.Unknown,
  }).pipe(Category.withNetworkError) {}

/**
 * @description Flowin answered the token request with a non-2xx, non-5xx status, e.g. rejected client credentials.
 */
export class FlowinTokenRequestRejected
  extends /*@__PURE__*/ Schema.TaggedError<FlowinTokenRequestRejected>()('FlowinTokenRequestRejected', {
    message: Schema.String,
    status: Schema.Number,
    body: Schema.String,
  }).pipe(Category.withAuthError)
{
  override readonly [ErrorReporter.attributes] = { status: this.status };
}

/**
 * @description Flowin answered the token request with a 5xx status: a server-side failure, not rejected credentials.
 */
export class FlowinTokenRequestServerError
  extends /*@__PURE__*/ Schema.TaggedError<FlowinTokenRequestServerError>()('FlowinTokenRequestServerError', {
    message: Schema.String,
    status: Schema.Number,
    body: Schema.String,
  }).pipe(Category.withServerError, /*@__PURE__*/ Category.withRetryable())
{
  override readonly [ErrorReporter.attributes] = { status: this.status };
}

/**
 * @description The token endpoint answered 2xx but its body could not be read as JSON.
 */
export class FlowinTokenResponseUnreadable
  extends /*@__PURE__*/ Schema.TaggedError<FlowinTokenResponseUnreadable>()('FlowinTokenResponseUnreadable', {
    message: Schema.String,
    status: Schema.Number,
    cause: Schema.Unknown,
  }).pipe(Category.withParseError)
{
  override readonly [ErrorReporter.attributes] = { status: this.status };
}

/**
 * @description The token endpoint answered 2xx with JSON that does not match the documented token response.
 */
export class FlowinTokenResponseInvalid
  extends /*@__PURE__*/ Schema.TaggedError<FlowinTokenResponseInvalid>()('FlowinTokenResponseInvalid', {
    message: Schema.String,
    status: Schema.Number,
    cause: Schema.Unknown,
  }).pipe(Category.withParseError)
{
  override readonly [ErrorReporter.attributes] = { status: this.status };
}

/**
 * @description Minting a token ran past its time limit; every caller waiting on that mint fails with this. Deliberately not retryable: the 60s limit
 * bounds the single-flight mint itself, so retry policies must not extend it — a later call mints afresh once the mint has timed out.
 */
export class FlowinTokenRequestTimedOut
  extends /*@__PURE__*/ Schema.TaggedError<FlowinTokenRequestTimedOut>()('FlowinTokenRequestTimedOut', {
    message: Schema.String,
    timeoutMs: Schema.Number,
  }).pipe(Category.withTimeoutError)
{
  override readonly [ErrorReporter.attributes] = { timeoutMs: this.timeoutMs };
}

/**
 * @description Flowin rejected the access token with a 401 even after the cached token was dropped and a fresh one minted. The credentials, the
 * client certificate, or the token itself are being rejected, as distinct from another 4xx the request earned.
 */
export class FlowinAuthenticationError
  extends /*@__PURE__*/ Schema.TaggedError<FlowinAuthenticationError>()('FlowinAuthenticationError', {
    message: Schema.String,
    status: Schema.Number,
    body: /*@__PURE__*/ Schema.optional(Schema.Unknown),
    cause: /*@__PURE__*/ Schema.optional(Schema.Unknown),
  }).pipe(Category.withAuthError)
{
  override readonly [ErrorReporter.attributes] = { status: this.status };
}

/**
 * @description An API operation ran past its per-request timeout (see `requestTimeoutMillis` on the credentials config) and was abandoned. Marked
 * retryable so reads get the bounded default retries (each attempt timeout-bounded again); mutating operations keep their one attempt by default.
 */
export class FlowinRequestTimedOut
  extends /*@__PURE__*/ Schema.TaggedError<FlowinRequestTimedOut>()('FlowinRequestTimedOut', {
    message: Schema.String,
    timeoutMs: Schema.Number,
  }).pipe(Category.withTimeoutError, /*@__PURE__*/ Category.withRetryable())
{
  override readonly [ErrorReporter.attributes] = { timeoutMs: this.timeoutMs };
}

/**
 * @description No `Signature` header reached the receiver.
 */
export class FlowinWebhookSignatureMissing
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSignatureMissing>()('FlowinWebhookSignatureMissing', { message: Schema.String }).pipe(
    Category.withAuthError
  ) {}

/**
 * @description The `Signature` header is not a compact JWT.
 */
export class FlowinWebhookSignatureMalformed
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSignatureMalformed>()('FlowinWebhookSignatureMalformed', {
    message: Schema.String,
    cause: /*@__PURE__*/ Schema.optional(Schema.Unknown),
  }).pipe(Category.withAuthError) {}

/**
 * @description The JWT names an algorithm Flowin does not sign webhooks with.
 */
export class FlowinWebhookSignatureAlgorithmUnsupported
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSignatureAlgorithmUnsupported>()('FlowinWebhookSignatureAlgorithmUnsupported', {
    message: Schema.String,
    alg: Schema.String,
  }).pipe(Category.withAuthError)
{
  override readonly [ErrorReporter.attributes] = { alg: this.alg };
}

/**
 * @description The JWT carries no `kid`, so no signing key can be selected.
 */
export class FlowinWebhookSignatureKeyIdMissing
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSignatureKeyIdMissing>()('FlowinWebhookSignatureKeyIdMissing', {
    message: Schema.String,
  }).pipe(Category.withAuthError) {}

/**
 * @description Flowin's signing keys endpoint could not be read.
 */
export class FlowinWebhookSignatureKeysUnavailable
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSignatureKeysUnavailable>()('FlowinWebhookSignatureKeysUnavailable', {
    message: Schema.String,
    keysUrl: Schema.String,
    cause: /*@__PURE__*/ Schema.optional(Schema.Unknown),
  }).pipe(Category.withNetworkError)
{
  override readonly [ErrorReporter.attributes] = { keysUrl: this.keysUrl };
}

/**
 * @description The keys endpoint returned no RSA key with the `kid` the JWT names.
 */
export class FlowinWebhookSigningKeyNotFound
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSigningKeyNotFound>()('FlowinWebhookSigningKeyNotFound', {
    message: Schema.String,
    kid: Schema.String,
    keysUrl: Schema.String,
  }).pipe(Category.withNotFoundError)
{
  override readonly [ErrorReporter.attributes] = { kid: this.kid, keysUrl: this.keysUrl };
}

/**
 * @description The JWT failed verification: its signature, audience or issuer does not match, or it expired.
 */
export class FlowinWebhookSignatureRejected
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSignatureRejected>()('FlowinWebhookSignatureRejected', {
    message: Schema.String,
    issuer: Schema.String,
    cause: /*@__PURE__*/ Schema.optional(Schema.Unknown),
  }).pipe(Category.withAuthError)
{
  override readonly [ErrorReporter.attributes] = { issuer: this.issuer };
}

/**
 * @description The signed body digest does not match the delivered body.
 */
export class FlowinWebhookBodyDigestMismatch
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookBodyDigestMismatch>()('FlowinWebhookBodyDigestMismatch', {
    message: Schema.String,
    eventId: /*@__PURE__*/ Schema.optional(Schema.String),
  }).pipe(Category.withAuthError)
{
  override readonly [ErrorReporter.attributes] = { eventId: this.eventId };
}

/**
 * @description Everything verifying a delivery's signature can fail with. Narrow with `catchTag` on the `_tag` of the class you handle.
 */
export type FlowinWebhookSignatureError =
  | FlowinWebhookSignatureMissing
  | FlowinWebhookSignatureMalformed
  | FlowinWebhookSignatureAlgorithmUnsupported
  | FlowinWebhookSignatureKeyIdMissing
  | FlowinWebhookSignatureKeysUnavailable
  | FlowinWebhookSigningKeyNotFound
  | FlowinWebhookSignatureRejected
  | FlowinWebhookBodyDigestMismatch;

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
