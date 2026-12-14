/**
 * @description Flowin retry configuration.
 *
 * Defines the per-SDK `Retry` Context.Service tag that the generated operations wire into `API.make`. Callers can install a blanket retry policy at
 * the layer level and have every Flowin API call below it pick it up:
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
 * @description Provides a custom retry policy to every Flowin API call below it.
 */
export const policy = (optionsOrFactory: Policy) => Effect.provide(Layer.succeed(Retry, optionsOrFactory));

/**
 * @description Disables all automatic retries.
 */
export const none = /*@__PURE__*/ Effect.provide(/*@__PURE__*/ Layer.succeed(Retry, { while: () => false }));

/**
 * @description Apply the throttling retry policy (retries throttling errors indefinitely).
 */
export const throttling = /*@__PURE__*/ policy(throttlingFactory);

/**
 * @description Apply the transient retry policy (retries all transient errors indefinitely).
 */
export const transient = /*@__PURE__*/ policy(transientFactory);
