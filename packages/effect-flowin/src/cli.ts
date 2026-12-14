#!/usr/bin/env node
/**
 * @description The `effect-flowin` command line: every Flowin GET operation, grouped by domain, printing the JSON:API response as pretty JSON.
 *
 * Credentials come from the `FLOWIN_*` environment variables (see `CredentialsFromEnv`). Run with `pnpm build && pnpm cli <command>` in this package
 * (the script runs the built `dist/cli.js`, like the installed `effect-flowin` binary does).
 */
import * as NodeRuntime from '@effect/platform-node/NodeRuntime';
import * as NodeServices from '@effect/platform-node/NodeServices';
import * as Command from 'effect/cli/Command';
import * as Effect from 'effect/Effect';

import type { FlowinLayer } from '#/commands/run.ts';

import { peppolCommand } from '#/commands/peppol.ts';
import { reportingCommand } from '#/commands/reporting.ts';
import { suppliersCommand } from '#/commands/suppliers.ts';
import { zoomitCommand } from '#/commands/zoomit.ts';
import { CredentialsFromEnv } from '#/credentials.ts';

/**
 * @description The CLI, with every command group running on `layer`. The layer is provided inside each leaf handler, so `--help` and `--version` work
 * without any `FLOWIN_*` variables set.
 */
export const makeCli = (layer: FlowinLayer = CredentialsFromEnv) =>
  Command.make('effect-flowin').pipe(
    Command.withSubcommands([suppliersCommand(layer), peppolCommand(layer), zoomitCommand(layer), reportingCommand(layer)])
  );

const main = Command.run(makeCli(), { version: '1.2.0' });

// Error reporting is off: leaf handlers print failures as JSON on stderr, and the CLI renders parse errors itself. This keeps stdout JSON-only.
NodeRuntime.runMain({ disableErrorReporting: true })(main.pipe(Effect.provide(NodeServices.layer)));
