#!/usr/bin/env node
/**
 * @description The `effect-flowin` command line: every Flowin GET operation, grouped by domain, printing the JSON:API response as pretty JSON.
 *
 * Credentials come from the `FLOWIN_*` environment variables, overridable per invocation with the global `--client-id`, `--client-secret-file`,
 * `--base-url`, `--token-url`, `--request-timeout-ms`, `--cert-file`, `--cert-key-file`, `--ca-file` and `--cert-passphrase-file` flags (see
 * `credentialsWithOverrides`); the argv `--client-secret` and `--cert-passphrase` flags remain but are deprecated because argv values are visible in
 * process listings. Run with `pnpm build && pnpm cli <command>` in this package (the script runs the built `dist/cli.mjs`, like the installed
 * `effect-flowin` binary does). Importing this module only builds the command tree; the run starts only when the module is the process entry point.
 */

import * as NodeRuntime from '@effect/platform-node/NodeRuntime';
import * as NodeServices from '@effect/platform-node/NodeServices';
import * as Command from 'effect/cli/Command';
import * as Effect from 'effect/Effect';
import * as FileSystem from 'effect/FileSystem';
import * as Logger from 'effect/Logger';
import { pathToFileURL } from 'node:url';

import { credentialSettings } from '#/commands/flags.ts';
import { peppolCommand } from '#/commands/peppol.ts';
import { reportingCommand } from '#/commands/reporting.ts';
import { suppliersCommand } from '#/commands/suppliers.ts';
import { zoomitCommand } from '#/commands/zoomit.ts';
import { version } from '#/package.json';

/**
 * @description The CLI command tree. No layer is threaded through the commands: the credential flags are global settings, read by the shared handler
 * helper after parsing, so `--help` and `--version` work without any `FLOWIN_*` variables set.
 */
export const cli = /*@__PURE__*/ Command.make('effect-flowin').pipe(
  /*@__PURE__*/ Command.withDescription('Flowin e-invoicing API: read suppliers, Peppol and Zoomit documents, and reporting data'),
  /*@__PURE__*/ Command.withSubcommands([suppliersCommand, peppolCommand, zoomitCommand, reportingCommand]),
  /*@__PURE__*/ Command.withGlobalFlags(credentialSettings),
  /*@__PURE__*/ Command.provide(/*@__PURE__*/ Logger.layer([Logger.consolePretty({ colors: 'auto' })]))
);

// Entry-point guard: specs and library importers load this module for the command tree, so the CLI run starts only when this file (or its built
// `dist/cli.mjs`, reached directly or through the installed bin symlink) is the process entry point. The realpath resolves the bin symlink.
Effect.gen(function* () {
  const entry = process.argv[1];
  if (entry === undefined) return;
  const fileSystem = yield* FileSystem.FileSystem;
  const realEntry = yield* fileSystem.realPath(entry).pipe(Effect.orElseSucceed(() => entry));
  const href = yield* Effect.try({ try: () => pathToFileURL(realEntry).href, catch: () => '' }).pipe(Effect.orElseSucceed(() => ''));
  if (import.meta.url !== href) return;
  yield* Command.run(cli, { version });
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
