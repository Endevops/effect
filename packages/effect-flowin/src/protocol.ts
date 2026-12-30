/**
 * @description Flowin's wire protocol -- hand-written.
 *
 * Flowin serves JSON:API documents over OAuth2 bearer auth. Core's `restProtocol` does the reading (success bodies, status classes, typed errors);
 * this module supplies what is Flowin's own: the bearer header, the `application/vnd.api+json` media type on every JSON body, and Flowin's `{ errors:
 * [{ code, detail }] }` failure envelope.
 *
 * `call` and `stream` route the send path through {@link FlowinHttpClient} (the client carrying the client certificate), overriding whatever
 * `HttpClient.HttpClient` is ambient. Retries and telemetry stay where core applies them.
 *
 * Two transport rules sit in `call`, below core's retry policy: each attempt is bounded by the configured per-request timeout, and a 401 drops the
 * cached token, remints, and retries the operation exactly once. The resend lives inside `call`, so it doubles the sends per policy attempt — a
 * caller policy that retries regardless of classification can send more than twice in total. A second 401 fails with `FlowinAuthenticationError`,
 * which core's retry policies do not treat as retryable. Resending after a 401 is safe even for mutating operations: the server rejected the request
 * before acting on it.
 */

import type { EncodeArgs, ErrorOf, Operation, ProtocolOf } from '@distilled.cloud/core/protocol';
import type { RestErrorEnvelope } from '@distilled.cloud/core/protocol-rest';

import { restProtocol, unknownErrorProps } from '@distilled.cloud/core/protocol-rest';
import * as Arr from 'effect/Array';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import * as HttpClient from 'effect/http/HttpClient';
import * as HttpClientRequest from 'effect/http/HttpClientRequest';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Redacted from 'effect/Redacted';
import * as Stream from 'effect/Stream';

import type { FlowinServiceError } from './errors.ts';

import { Credentials, DEFAULT_REQUEST_TIMEOUT_MS, FlowinHttpClient } from './credentials.ts';
import { FlowinAuthenticationError, FlowinParseError, FlowinRequestTimedOut, UnknownFlowinError } from './errors.ts';

/**
 * @description The media type Flowin's JSON:API documents are sent and received with.
 */
export const JSON_API_MEDIA_TYPE = 'application/vnd.api+json';

/**
 * @description Flowin's failure envelope: `{ errors: [{ code, detail, source? }] }`. The first entry names the failure, `detail` is the message.
 */
const flowinErrorEnvelope = (body: unknown): Option.Option<RestErrorEnvelope> => {
  if (!Predicate.isObject(body)) return Option.none();
  return Option.fromNullishOr(body['errors']).pipe(
    Option.filter((errors): errors is ReadonlyArray<unknown> => Arr.isArray(errors)),
    Option.flatMap(errors => Arr.get(errors, 0)),
    Option.filter(errors => Predicate.isObject(errors)),
    Option.map(entry => {
      const { code, detail, title } = entry;
      const message = Predicate.isString(detail) ? detail : Predicate.isString(title) ? title : undefined;
      return { ...(Predicate.isString(code) ? { code } : {}), ...(Predicate.isUndefined(message) ? {} : { message }) } satisfies RestErrorEnvelope;
    }),
    Option.filter(envelope => envelope.code !== undefined || envelope.message !== undefined)
  );
};

const isEmptyBody = /*@__PURE__*/ Predicate.isTagged('Empty');

const resolveCredentials = /*@__PURE__*/ Effect.flatMap(Credentials, svc => svc.resolve);

const base = /*@__PURE__*/ restProtocol({
  credentials: resolveCredentials,
  baseUrl: creds => creds.apiBaseUrl,
  headers: creds => ({ Authorization: `Bearer ${Redacted.value(creds.token)}` }),
  errorEnvelope: body => Option.getOrUndefined(flowinErrorEnvelope(body)),
  errorFieldsAt: '/errors/0',
  unknownError: info => new UnknownFlowinError(unknownErrorProps(info)),
  parseError: ({ body, cause }) => new FlowinParseError({ body, cause }),
});

/**
 * @description Sends a bodied request with the JSON:API media type. Bodies core already typed (the raw XML payloads) keep their own `Content-Type`.
 */
const withJsonApiMediaType = (request: HttpClientRequest.HttpClientRequest): HttpClientRequest.HttpClientRequest => {
  if (isEmptyBody(request.body)) return request;
  const contentType = request.headers['content-type'];
  return Predicate.isUndefined(contentType) || contentType === 'application/json'
    ? HttpClientRequest.setHeader(request, 'content-type', JSON_API_MEDIA_TYPE)
    : request;
};

const call = base.call;
const stream = base.stream;

/**
 * @description The Flowin client with the JSON:API media type applied, so `call`/`stream` (which build requests internally) send the same body
 * `encode` does.
 */
const flowinClient = FlowinHttpClient.pipe(Effect.map(client => HttpClient.mapRequest(request => withJsonApiMediaType(request))(client)));

/**
 * @description The metadata operation (`GET /peppol/inbound-documents/{documentId}`): Flowin answers it with the document itself unless the caller
 * asks for JSON:API, so this operation — and only this one — sends `Accept: application/vnd.api+json`. The download operation (a different name)
 * sends no `Accept`, i.e. the wildcard the server requires for document bytes. The generated config carries the operation's span name rather than
 * core's `operationName`, so the match reads it there.
 */
const METADATA_OPERATION = 'GetPeppolInboundDocument';

const isMetadataOperation = (config: Operation['config']): boolean =>
  config.operationName === METADATA_OPERATION || ('span' in config && config.span === METADATA_OPERATION);

const withMetadataAccept = (request: HttpClientRequest.HttpClientRequest): HttpClientRequest.HttpClientRequest =>
  HttpClientRequest.setHeader(request, 'accept', JSON_API_MEDIA_TYPE);

const clientFor = (operation: Operation) =>
  isMetadataOperation(operation.config) ? flowinClient.pipe(Effect.map(client => HttpClient.mapRequest(withMetadataAccept)(client))) : flowinClient;

const isUnauthorizedTag = /*@__PURE__*/ Predicate.isTagged('Unauthorized');
const isUnknownFlowinTag = /*@__PURE__*/ Predicate.isTagged('UnknownFlowinError');

const isUnauthorizedError = (error: unknown): boolean => {
  if (!Predicate.isObject(error)) return false;
  const status: unknown = error['status'];
  return isUnauthorizedTag(error) || (isUnknownFlowinTag(error) && status === 401);
};

const authenticationError = (second: unknown): FlowinAuthenticationError => {
  const message = Predicate.isObject(second) && Predicate.isString(second['message']) ? second['message'] : undefined;
  const body = Predicate.isObject(second) ? second['body'] : undefined;
  return new FlowinAuthenticationError({
    message: `Flowin rejected the access token after reminting (401)${message === undefined ? '' : `: ${message}`}; check the client credentials and client certificate`,
    status: 401,
    ...(body === undefined ? {} : { body }),
    cause: second,
  });
};

const timedOut = (timeoutMs: number): FlowinRequestTimedOut =>
  new FlowinRequestTimedOut({ message: `The Flowin request timed out after ${Duration.millis(timeoutMs).pipe(Duration.format)}`, timeoutMs });

const methods = {
  encode: (args: EncodeArgs) =>
    Effect.map(base.encode(args), request => (isMetadataOperation(args.config) ? withMetadataAccept(request) : request)).pipe(
      Effect.map(a => withJsonApiMediaType(a))
    ),
  decode: base.decode,
  ...(Predicate.isUndefined(call)
    ? {}
    : {
        // One attempt (through the operation's client, metadata Accept included), abandoned at the configured per-request timeout; a 401 drops
        // the cached token, remints, and retries once.
        call: (operation: Operation, input: unknown) => {
          const attempt = () =>
            Effect.flatMap(Credentials, svc => {
              const timeoutMs = svc.requestTimeoutMillis ?? DEFAULT_REQUEST_TIMEOUT_MS;
              return Effect.timeoutOrElse(call(operation, input).pipe(Effect.provideServiceEffect(HttpClient.HttpClient, clientFor(operation))), {
                duration: Duration.millis(timeoutMs),
                orElse: () => Effect.fail(timedOut(timeoutMs)),
              });
            });
          return attempt().pipe(
            Effect.catchIf(
              (error: unknown): boolean => isUnauthorizedError(error),
              () =>
                Effect.flatMap(Credentials, svc => svc.invalidate).pipe(
                  Effect.andThen(
                    attempt().pipe(
                      Effect.catchIf(
                        (error: unknown): boolean => isUnauthorizedError(error),
                        second => Effect.fail(authenticationError(second))
                      )
                    )
                  )
                )
            )
          );
        },
      }),
  ...(Predicate.isUndefined(stream)
    ? {}
    : {
        stream: (operation: Operation, input: unknown) =>
          Stream.provideServiceEffect(stream(operation, input), HttpClient.HttpClient, clientFor(operation)),
      }),
};

// No `satisfies Protocol<unknown, unknown>` here: its contextual error type widens the `call` chain's inference to `unknown`. The annotation
// below checks the shape precisely instead.
export const FlowinProtocol: ProtocolOf<typeof methods> = methods;

/**
 * @description What every generated Flowin operation fails with besides its own errors: the service's errors, the protocol's, and what resolving the
 * credentials fails with.
 */
export type FlowinOpError = FlowinServiceError | ErrorOf<typeof FlowinProtocol>;

/**
 * @description Context (requirements) shared by every generated Flowin operation. The `HttpClient.HttpClient` member is the runtime's own addition
 * per operation; every send still goes through {@link FlowinHttpClient}, so an ambient `HttpClient` is never used.
 */
export type FlowinOpContext = Credentials | FlowinHttpClient | HttpClient.HttpClient;
