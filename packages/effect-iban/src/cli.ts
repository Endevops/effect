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

import { version } from '#/package.json';

import { bicCommand } from './commands/bic.ts';
import { ibanCommand } from './commands/iban.ts';
import { registryCommand } from './commands/registry.ts';

const cli = Command.make('iban').pipe(Command.withSubcommands([registryCommand, ibanCommand, bicCommand]));

Command.run(cli, { version }).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
