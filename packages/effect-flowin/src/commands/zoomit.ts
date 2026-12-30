/**
 * @description `zoomit` command group -- the Zoomit GET operations: one invoice, one credit note, and the document list.
 */

import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';
import * as Option from 'effect/Option';

import * as Flowin from '#/index.ts';

import { statusChangedFlags, supplierIdArgument } from './flags.ts';
import { call } from './run.ts';

const invoice = /*@__PURE__*/ Command.make('invoices').pipe(
  /*@__PURE__*/ Command.withDescription('Outbound Zoomit invoices sent through Flowin'),
  /*@__PURE__*/ Command.withSubcommands([
    /*@__PURE__*/ Command.make(
      'get',
      { supplierId: supplierIdArgument, invoiceId: Argument.String('invoiceId').pipe(Argument.withDescription('UUID of the Zoomit invoice')) },
      ({ supplierId, invoiceId }) => call(Flowin.getZoomitInvoice({ invoiceId, supplierId }))
    ).pipe(/*@__PURE__*/ Command.withDescription('Get one Zoomit invoice (GET /zoomit/suppliers/{supplierId}/invoices/{invoiceId})')),
  ])
);

const creditNote = /*@__PURE__*/ Command.make('credit-notes').pipe(
  /*@__PURE__*/ Command.withDescription('Outbound Zoomit credit notes sent through Flowin'),
  /*@__PURE__*/ Command.withSubcommands([
    /*@__PURE__*/ Command.make(
      'get',
      {
        supplierId: supplierIdArgument,
        creditNoteId: /*@__PURE__*/ Argument.String('creditNoteId').pipe(/*@__PURE__*/ Argument.withDescription('UUID of the Zoomit credit note')),
      },
      ({ supplierId, creditNoteId }) => call(Flowin.getZoomitCreditNote({ creditNoteId, supplierId }))
    ).pipe(/*@__PURE__*/ Command.withDescription('Get one Zoomit credit note (GET /zoomit/suppliers/{supplierId}/credit-notes/{creditNoteId})')),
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
).pipe(/*@__PURE__*/ Command.withDescription('List Zoomit documents whose status changed in a window (GET /zoomit/documents)'));

const documents = /*@__PURE__*/ Command.make('documents').pipe(
  /*@__PURE__*/ Command.withDescription('Zoomit documents, listed by status change'),
  /*@__PURE__*/ Command.withSubcommands([documentsList])
);

/**
 * @description The `zoomit` command group.
 */
export const zoomitCommand = /*@__PURE__*/ Command.make('zoomit').pipe(
  /*@__PURE__*/ Command.withDescription('Zoomit: invoices, credit notes, and documents'),
  /*@__PURE__*/ Command.withSubcommands([invoice, creditNote, documents])
);
