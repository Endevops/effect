/**
 * @description `zoomit` command group -- the Zoomit GET operations: one invoice, one credit note, and the document list.
 */
import { Option } from 'effect';
import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';

import * as Flowin from '#/index.ts';

import type { FlowinLayer } from './run.ts';

import { call, statusChangedFlags } from './run.ts';

/**
 * @description The `zoomit` command group.
 */
export const zoomitCommand = (layer: FlowinLayer) => {
  const invoice = Command.make('invoices').pipe(
    Command.withSubcommands([
      Command.make('get', { supplierId: Argument.String('supplierId'), invoiceId: Argument.String('invoiceId') }, ({ supplierId, invoiceId }) =>
        call(Flowin.getZoomitInvoice({ invoiceId, supplierId }), layer)
      ).pipe(Command.withDescription('Get one Zoomit invoice')),
    ])
  );

  const creditNote = Command.make('credit-notes').pipe(
    Command.withSubcommands([
      Command.make(
        'get',
        { supplierId: Argument.String('supplierId'), creditNoteId: Argument.String('creditNoteId') },
        ({ supplierId, creditNoteId }) => call(Flowin.getZoomitCreditNote({ creditNoteId, supplierId }), layer)
      ).pipe(Command.withDescription('Get one Zoomit credit note')),
    ])
  );

  const documentsList = Command.make('list', statusChangedFlags, ({ fromStatusChanged, pageNumber, pageSize, supplierId, toStatusChanged }) =>
    call(
      Flowin.listZoomitDocuments({
        fromStatusChanged,
        page_number_: Option.getOrUndefined(pageNumber),
        page_size_: Option.getOrUndefined(pageSize),
        supplierId: Option.getOrUndefined(supplierId),
        toStatusChanged: Option.getOrUndefined(toStatusChanged),
      }),
      layer
    )
  ).pipe(Command.withDescription('List Zoomit documents whose status changed in a window'));

  const documents = Command.make('documents').pipe(Command.withSubcommands([documentsList]));

  return Command.make('zoomit').pipe(Command.withSubcommands([invoice, creditNote, documents]));
};
