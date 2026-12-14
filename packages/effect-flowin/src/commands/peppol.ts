/**
 * @description `peppol` command group -- the Peppol GET operations: registrations, outbound invoice and credit note lookups, outbound and inbound
 * document lists, one inbound document download, and inbound business statuses.
 */
import { Option } from 'effect';
import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';

import * as Flowin from '#/index.ts';

import type { FlowinLayer } from './run.ts';

import { call, statusChangedFlags } from './run.ts';

/**
 * @description The `peppol` command group.
 */
export const peppolCommand = (layer: FlowinLayer) => {
  const registrations = Command.make('registrations').pipe(
    Command.withSubcommands([
      Command.make('list', { supplierId: Argument.String('supplierId') }, ({ supplierId }) =>
        call(Flowin.getPeppolRegistrations({ supplierId }), layer)
      ).pipe(Command.withDescription('List the Peppol registrations of a supplier')),
    ])
  );

  const outboundInvoice = Command.make('outbound-invoices').pipe(
    Command.withSubcommands([
      Command.make('get', { supplierId: Argument.String('supplierId'), invoiceId: Argument.String('invoiceId') }, ({ supplierId, invoiceId }) =>
        call(Flowin.getPeppolOutboundInvoice({ invoiceId, supplierId }), layer)
      ).pipe(Command.withDescription('Get one outbound Peppol invoice')),
    ])
  );

  const outboundCreditNote = Command.make('outbound-credit-notes').pipe(
    Command.withSubcommands([
      Command.make(
        'get',
        { supplierId: Argument.String('supplierId'), creditNoteId: Argument.String('creditNoteId') },
        ({ supplierId, creditNoteId }) => call(Flowin.getPeppolOutboundCreditNote({ creditNoteId, supplierId }), layer)
      ).pipe(Command.withDescription('Get one outbound Peppol credit note')),
    ])
  );

  const outboundDocumentsList = Command.make('list', statusChangedFlags, ({ fromStatusChanged, pageNumber, pageSize, supplierId, toStatusChanged }) =>
    call(
      Flowin.listPeppolOutboundDocuments({
        fromStatusChanged,
        page_number_: Option.getOrUndefined(pageNumber),
        page_size_: Option.getOrUndefined(pageSize),
        supplierId: Option.getOrUndefined(supplierId),
        toStatusChanged: Option.getOrUndefined(toStatusChanged),
      }),
      layer
    )
  ).pipe(Command.withDescription('List outbound Peppol documents whose status changed in a window'));

  const outboundDocuments = Command.make('outbound-documents').pipe(Command.withSubcommands([outboundDocumentsList]));

  const inboundList = Command.make(
    'list',
    {
      fromCreatedAt: Flag.optional(Flag.String('from-created-at').pipe(Flag.withDescription('Only documents created at or after this date-time'))),
      pageNumber: Flag.optional(Flag.Int('page-number').pipe(Flag.withDescription('Page number (page[number])'))),
      pageSize: Flag.optional(Flag.Int('page-size').pipe(Flag.withDescription('Page size, 1-2000 (page[size])'))),
      supplierId: Flag.optional(Flag.String('supplier-id')),
      technicalStatus: Flag.Literals('technical-status', ['accepted', 'rejected']).pipe(
        Flag.atLeast(0),
        Flag.withDescription('Filter by technical status, repeatable. When absent, only accepted documents are returned')
      ),
    },
    ({ fromCreatedAt, pageNumber, pageSize, supplierId, technicalStatus }) =>
      call(
        Flowin.listPeppolInboundDocuments({
          fromCreatedAt: Option.getOrUndefined(fromCreatedAt),
          page_number_: Option.getOrUndefined(pageNumber),
          page_size_: Option.getOrUndefined(pageSize),
          supplierId: Option.getOrUndefined(supplierId),
          technicalStatus: technicalStatus.length > 0 ? [...technicalStatus] : undefined,
        }),
        layer
      )
  ).pipe(Command.withDescription('List inbound Peppol documents'));

  const inboundGet = Command.make(
    'get',
    {
      documentId: Argument.String('documentId'),
      format: Flag.optional(
        Flag.Literals('format', [
          'bis-billing',
          'bis-self-billing',
          'si-ubl',
          'x-rechnung',
          'france-cius-ubl',
          'france-extended-ubl',
          'france-cius-cii',
          'france-extended-cii',
          'factur-x',
        ]).pipe(Flag.withDescription('Representation format to download; absent returns the original document'))
      ),
    },
    ({ documentId, format }) => call(Flowin.getPeppolInboundDocument({ documentId, format: Option.getOrUndefined(format) }), layer)
  ).pipe(Command.withDescription('Download one inbound Peppol document'));

  const businessStatusList = Command.make('list', { documentId: Argument.String('documentId') }, ({ documentId }) =>
    call(Flowin.listPeppolInboundDocumentBusinessStatuses({ documentId }), layer)
  ).pipe(Command.withDescription('List the business statuses of an inbound document'));

  const businessStatusGet = Command.make(
    'get',
    { documentId: Argument.String('documentId'), businessStatusId: Argument.String('businessStatusId') },
    ({ documentId, businessStatusId }) => call(Flowin.getPeppolInboundDocumentBusinessStatus({ businessStatusId, documentId }), layer)
  ).pipe(Command.withDescription('Get one business status of an inbound document'));

  const businessStatuses = Command.make('business-statuses').pipe(Command.withSubcommands([businessStatusList, businessStatusGet]));

  const inboundDocuments = Command.make('inbound-documents').pipe(Command.withSubcommands([inboundList, inboundGet, businessStatuses]));

  return Command.make('peppol').pipe(
    Command.withSubcommands([registrations, outboundInvoice, outboundCreditNote, outboundDocuments, inboundDocuments])
  );
};
