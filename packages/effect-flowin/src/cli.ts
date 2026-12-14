#!/usr/bin/env node
/**
 * @description The `effect-flowin` command line: every Flowin GET operation, grouped by domain, printing the JSON:API response as pretty JSON.
 *
 * Credentials come from the `FLOWIN_*` environment variables, overridable per invocation with the global `--client-id`, `--client-secret`,
 * `--base-url`, `--token-url`, `--cert-file`, `--cert-key-file`, `--ca-file` and `--cert-passphrase` flags (see `credentialsWithOverrides`). Run with
 * `pnpm build && pnpm cli <command>` in this package (the script runs the built `dist/cli.js`, like the installed `effect-flowin` binary does).
 */
import * as NodeRuntime from '@effect/platform-node/NodeRuntime';
import * as NodeServices from '@effect/platform-node/NodeServices';
import * as Command from 'effect/cli/Command';
import * as Effect from 'effect/Effect';

import { peppolCommand } from '#/commands/peppol.ts';
import { reportingCommand } from '#/commands/reporting.ts';
import { credentialSettings } from '#/commands/run.ts';
import { suppliersCommand } from '#/commands/suppliers.ts';
import { zoomitCommand } from '#/commands/zoomit.ts';

/**
 * @description The CLI command tree. No layer is threaded through the commands: the credential flags are global settings, read by the shared handler
 * helper after parsing, so `--help` and `--version` work without any `FLOWIN_*` variables set.
 */
export const cli = Command.make('effect-flowin').pipe(
  Command.withDescription('Flowin e-invoicing API: read suppliers, Peppol and Zoomit documents, and reporting data'),
  Command.withSubcommands([suppliersCommand(), peppolCommand(), zoomitCommand(), reportingCommand()]),
  Command.withGlobalFlags(credentialSettings)
);

const main = Command.run(cli, { version: '1.2.0' });

// Error reporting is off: leaf handlers print failures as JSON on stderr, and the CLI renders parse errors itself. This keeps stdout JSON-only.
NodeRuntime.runMain({ disableErrorReporting: true })(main.pipe(Effect.provide(NodeServices.layer)));
