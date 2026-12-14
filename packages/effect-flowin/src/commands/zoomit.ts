/**
 * @description `zoomit` command group -- the Zoomit GET operations: one invoice, one credit note, and the document list.
 */
import { Option } from 'effect';
import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';

import * as Flowin from '#/index.ts';

import { call, statusChangedFlags, supplierIdArgument } from './run.ts';

/**
 * @description The `zoomit` command group.
 */
export const zoomitCommand = () => {
  const invoice = Command.make('invoices').pipe(
    Command.withDescription('Outbound Zoomit invoices sent through Flowin'),
    Command.withSubcommands([
      Command.make(
        'get',
        { supplierId: supplierIdArgument, invoiceId: Argument.String('invoiceId').pipe(Argument.withDescription('UUID of the Zoomit invoice')) },
        ({ supplierId, invoiceId }) => call(Flowin.getZoomitInvoice({ invoiceId, supplierId }))
      ).pipe(Command.withDescription('Get one Zoomit invoice (GET /zoomit/suppliers/{supplierId}/invoices/{invoiceId})')),
    ])
  );

  const creditNote = Command.make('credit-notes').pipe(
    Command.withDescription('Outbound Zoomit credit notes sent through Flowin'),
    Command.withSubcommands([
      Command.make(
        'get',
        {
          supplierId: supplierIdArgument,
          creditNoteId: Argument.String('creditNoteId').pipe(Argument.withDescription('UUID of the Zoomit credit note')),
        },
        ({ supplierId, creditNoteId }) => call(Flowin.getZoomitCreditNote({ creditNoteId, supplierId }))
      ).pipe(Command.withDescription('Get one Zoomit credit note (GET /zoomit/suppliers/{supplierId}/credit-notes/{creditNoteId})')),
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
      })
    )
  ).pipe(Command.withDescription('List Zoomit documents whose status changed in a window (GET /zoomit/documents)'));

  const documents = Command.make('documents').pipe(
    Command.withDescription('Zoomit documents, listed by status change'),
    Command.withSubcommands([documentsList])
  );

  return Command.make('zoomit').pipe(
    Command.withDescription('Zoomit: invoices, credit notes, and documents'),
    Command.withSubcommands([invoice, creditNote, documents])
  );
};
