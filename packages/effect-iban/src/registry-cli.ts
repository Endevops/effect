#!/usr/bin/env node
/**
 * @description Standalone registry-generation entry point: `registry build` without importing the IBAN/BIC commands (and therefore without importing
 * the generated country table), so the table can be regenerated after `src/data/countrySpecs.ts` is deleted or moved aside.
 *
 * Run with `pnpm registry:cli build --input registry/registry.txt --output src/data/countrySpecs.ts`.
 */

import * as NodeRuntime from '@effect/platform-node/NodeRuntime';
import * as NodeServices from '@effect/platform-node/NodeServices';
import * as Command from 'effect/cli/Command';
import * as Digest from 'effect/crypto/Digest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';

import packageJson from '#/package.json' with { type: 'json' };

import { registryCommand } from './commands/registry.ts';

const { version } = packageJson;

Command.run(registryCommand, { version }).pipe(Effect.provide(Layer.merge(NodeServices.layer, Digest.layerWebCrypto)), NodeRuntime.runMain());
