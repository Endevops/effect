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
    status: /*@__PURE__*/ Schema.optional(Schema.Number),
    cause: /*@__PURE__*/ Schema.optional(Schema.Unknown),
  }).pipe(Category.withNetworkError)
{
  override readonly [ErrorReporter.attributes] = { keysUrl: this.keysUrl, status: this.status };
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
 * @description The key with the requested `kid` is not a usable RSA public key.
 */
export class FlowinWebhookSigningKeyInvalid
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSigningKeyInvalid>()('FlowinWebhookSigningKeyInvalid', {
    message: Schema.String,
    kid: Schema.String,
    cause: /*@__PURE__*/ Schema.optional(Schema.Unknown),
  }).pipe(Category.withParseError)
{
  override readonly [ErrorReporter.attributes] = { kid: this.kid };
}

/**
 * @description The JWT failed verification: its signature, audience or issuer does not match, or it expired.
 */
export class FlowinWebhookSignatureRejected
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSignatureRejected>()('FlowinWebhookSignatureRejected', {
    message: Schema.String,
    issuer: Schema.String,
    applicationId: Schema.String,
    cause: /*@__PURE__*/ Schema.optional(Schema.Unknown),
  }).pipe(Category.withAuthError)
{
  override readonly [ErrorReporter.attributes] = { issuer: this.issuer, applicationId: this.applicationId };
}

/**
 * @description The JWT was issued further in the future than the tolerance allows.
 */
export class FlowinWebhookSignatureIssuedInFuture
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookSignatureIssuedInFuture>()('FlowinWebhookSignatureIssuedInFuture', {
    message: Schema.String,
    issuedAt: Schema.Number,
    toleranceSeconds: Schema.Number,
  }).pipe(Category.withAuthError)
{
  override readonly [ErrorReporter.attributes] = { issuedAt: this.issuedAt, toleranceSeconds: this.toleranceSeconds };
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
 * @description The caller's clock tolerance is not a non-negative number.
 */
export class FlowinWebhookToleranceInvalid
  extends /*@__PURE__*/ Schema.TaggedError<FlowinWebhookToleranceInvalid>()('FlowinWebhookToleranceInvalid', {
    message: Schema.String,
    toleranceSeconds: Schema.Number,
  }).pipe(Category.withConfigurationError)
{
  override readonly [ErrorReporter.attributes] = { toleranceSeconds: this.toleranceSeconds };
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
  | FlowinWebhookSigningKeyInvalid
  | FlowinWebhookSignatureRejected
  | FlowinWebhookSignatureIssuedInFuture
  | FlowinWebhookBodyDigestMismatch
  | FlowinWebhookToleranceInvalid;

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
