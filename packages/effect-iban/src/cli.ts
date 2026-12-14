#!/usr/bin/env node
/**
 * @description The `effect-iban` command line: registry code generation plus IBAN and BIC utilities, built with `effect/cli`.
 *
 * Run with `pnpm cli <command>` (or `node --conditions=bun ./src/cli.ts`).
 */
import * as NodeRuntime from '@effect/platform-node/NodeRuntime';
import * as NodeServices from '@effect/platform-node/NodeServices';
import * as Command from 'effect/cli/Command';
import * as Effect from 'effect/Effect';

import { bicCommand } from './commands/bic.ts';
import { ibanCommand } from './commands/iban.ts';
import { registryCommand } from './commands/registry.ts';

const cli = Command.make('effect-iban').pipe(Command.withSubcommands([registryCommand, ibanCommand, bicCommand]));

const main = Command.run(cli, { version: '0.1.0' });

NodeRuntime.runMain(main.pipe(Effect.provide(NodeServices.layer)));
