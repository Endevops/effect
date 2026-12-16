/**
 * @description Flowin retry configuration.
 *
 * Defines the per-SDK `Retry` Context.Service tag that the generated operations wire into `API.make`. Callers can install a blanket retry policy at
 * the layer level and have every Flowin API call below it pick it up.
 *
 * Defaults differ by operation class (declared in the Smithy model, see `patches/retry-classification.patch.json`): reads -- every GET plus the POST
 * customer/document searches -- keep the core bounded default (transient errors only, at most 2 retries). Mutating operations (creates, update,
 * delete) have `maxAttempts: 1`: with no policy installed they are sent exactly once, so an ambiguous failure after the server committed cannot
 * duplicate a supplier, payment, invoice or credit note. A caller-installed policy overrides these defaults entirely.
 *
 * Peppol outbound invoice and credit-note creation carry the `Flowin-Integrator-Document-Reference` header as a stable per-call reference: a
 * reference the caller omits is filled with a fresh UUID once per call and sent unchanged on every retry, so a lost response can be recovered by
 * searching that reference. Flowin does not dedupe on it (a resubmission creates a new document and reassigns the reference), and no other mutating
 * operation has a dedupe field, so a caller policy that retries mutating operations can duplicate the resource.
 *
 * @example
 *   ```ts
 *   import * as Flowin from '@endevops/effect-flowin';
 *
 *   myEffect.pipe(Flowin.Retry.transient);
 *   Effect.provide(myEffect, Layer.succeed(Flowin.Retry.Retry, customPolicy));
 *   ```;
 */

import type { Policy } from '@distilled.cloud/core/retry';

import { throttlingFactory, transientFactory } from '@distilled.cloud/core/retry';
import * as Context from 'effect/Context';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';

export { type Options, type Factory, makeDefault, jittered, capped, throttlingOptions, transientOptions } from '@distilled.cloud/core/retry';

/**
 * @description Context tag for configuring retry behavior of Flowin API calls.
 */
export class Retry extends /*@__PURE__*/ Context.Service<Retry, Policy>()('@endevops/effect-flowin/retry') {}

/**
 * @description Provides a custom retry policy to every Flowin API call below it, overriding the per-operation defaults.
 */
export const policy = (optionsOrFactory: Policy) => Effect.provide(Layer.succeed(Retry, optionsOrFactory));

/**
 * @description Disables all automatic retries.
 */
export const none = /*@__PURE__*/ Effect.provide(/*@__PURE__*/ Layer.succeed(Retry, { while: () => false }));

/**
 * @description Apply the throttling retry policy. Retries throttling errors indefinitely: the backoff caps at 5s, but there is no retry limit and no
 * budget, so a persistently throttled call never gives up.
 */
export const throttling = /*@__PURE__*/ policy(throttlingFactory);

/**
 * @description Apply the transient retry policy. Retries transient errors indefinitely: the backoff caps at 5s, but there is no retry limit and no
 * budget, so a persistently failing call never gives up. On mutating operations this can create duplicates; see the module notes.
 */
export const transient = /*@__PURE__*/ policy(transientFactory);
