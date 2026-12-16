/**
 * @description `peppol` command group -- the Peppol GET operations: registrations, outbound invoice and credit note lookups, outbound and inbound
 * document lists, one inbound document download, and inbound business statuses.
 */

import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';

import * as Flowin from '#/index.ts';

import { documentIdArgument, statusChangedFlags, supplierIdArgument } from './flags.ts';
import { call, callDownload, CliUsageError, withErrorReporting } from './run.ts';

const registrations = Command.make('registrations').pipe(
  Command.withDescription('Peppol registrations of a supplier'),
  Command.withSubcommands([
    Command.make('list', { supplierId: supplierIdArgument }, ({ supplierId }) => call(Flowin.getPeppolRegistrations({ supplierId }))).pipe(
      Command.withDescription('List the Peppol registrations of a supplier (GET /peppol/suppliers/{supplierId}/registrations)')
    ),
  ])
);

const outboundInvoice = Command.make('outbound-invoices').pipe(
  Command.withDescription('Outbound Peppol invoices sent through Flowin'),
  Command.withSubcommands([
    Command.make(
      'get',
      {
        supplierId: supplierIdArgument,
        invoiceId: Argument.String('invoiceId').pipe(Argument.withDescription('UUID of the outbound Peppol invoice')),
      },
      ({ supplierId, invoiceId }) => call(Flowin.getPeppolOutboundInvoice({ invoiceId, supplierId }))
    ).pipe(Command.withDescription('Get one outbound Peppol invoice (GET /peppol/suppliers/{supplierId}/invoices/{invoiceId})')),
  ])
);

const outboundCreditNote = Command.make('outbound-credit-notes').pipe(
  Command.withDescription('Outbound Peppol credit notes sent through Flowin'),
  Command.withSubcommands([
    Command.make(
      'get',
      {
        supplierId: supplierIdArgument,
        creditNoteId: Argument.String('creditNoteId').pipe(Argument.withDescription('UUID of the outbound Peppol credit note')),
      },
      ({ supplierId, creditNoteId }) => call(Flowin.getPeppolOutboundCreditNote({ creditNoteId, supplierId }))
    ).pipe(Command.withDescription('Get one outbound Peppol credit note (GET /peppol/suppliers/{supplierId}/credit-notes/{creditNoteId})')),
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
    })
  )
).pipe(Command.withDescription('List outbound Peppol documents whose status changed in a window (GET /peppol/documents)'));

const outboundDocuments = Command.make('outbound-documents').pipe(
  Command.withDescription('Outbound Peppol documents, listed by status change'),
  Command.withSubcommands([outboundDocumentsList])
);

const inboundList = Command.make(
  'list',
  {
    fromCreatedAt: Flag.String('from-created-at').pipe(Flag.withDescription('Only documents created at or after this date-time'), Flag.optional),
    pageNumber: Flag.Int('page-number').pipe(Flag.withDescription('Page number (page[number])'), Flag.optional),
    pageSize: Flag.Int('page-size').pipe(Flag.withDescription('Page size, 1-2000 (page[size])'), Flag.optional),
    supplierId: Flag.String('supplier-id').pipe(Flag.withDescription('Only documents of this supplier (UUID)'), Flag.optional),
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
      })
    )
).pipe(Command.withDescription('List inbound Peppol documents (GET /peppol/inbound-documents)'));

const usageFailure = (message: string) => Effect.fail(CliUsageError.make({ message }));

const inboundGet = Command.make(
  'get',
  {
    documentId: documentIdArgument,
    format: Flag.Literals('format', [
      'bis-billing',
      'bis-self-billing',
      'si-ubl',
      'x-rechnung',
      'france-cius-ubl',
      'france-extended-ubl',
      'france-cius-cii',
      'france-extended-cii',
      'factur-x',
    ]).pipe(Flag.withDescription('Representation format to download; absent returns the original document'), Flag.optional),
    metadata: Flag.Boolean('metadata').pipe(
      Flag.withDescription('Print the JSON:API metadata (including available representations) instead of downloading the document'),
      Flag.withDefault(false)
    ),
    output: Flag.String('output').pipe(
      Flag.withDescription('Write the downloaded document bytes verbatim to this file (required for a download; binary content is never printed)'),
      Flag.optional
    ),
  },
  ({ documentId, format, metadata, output }) =>
    Effect.gen(function* () {
      const downloadFormat = Option.getOrUndefined(format);
      const outputFile = Option.getOrUndefined(output);
      // Flag validation runs before `call` provisions credentials, so a usage error is reported even with no FLOWIN_* configuration.
      if (metadata && outputFile !== undefined) {
        return yield* usageFailure('--output cannot be combined with --metadata: metadata is printed as JSON to stdout').pipe(withErrorReporting);
      }
      if (metadata && downloadFormat !== undefined) {
        return yield* usageFailure('--format cannot be used with --metadata: the format query parameter only applies to a download').pipe(
          withErrorReporting
        );
      }
      if (metadata) {
        return yield* call(Flowin.getPeppolInboundDocument({ documentId }));
      }
      if (outputFile === undefined) {
        return yield* usageFailure(
          'Refusing to print a binary document to stdout: pass --output <file> to save the download, or --metadata to print the metadata'
        ).pipe(withErrorReporting);
      }
      return yield* callDownload(outputFile)(Flowin.downloadPeppolInboundDocument({ documentId, format: downloadFormat }));
    })
).pipe(
  Command.withDescription(
    'Download one inbound Peppol document to --output, or print its metadata with --metadata (GET /peppol/inbound-documents/{documentId})'
  )
);

const businessStatusList = Command.make('list', { documentId: documentIdArgument }, ({ documentId }) =>
  call(Flowin.listPeppolInboundDocumentBusinessStatuses({ documentId }))
).pipe(Command.withDescription('List the business statuses of an inbound document (GET /peppol/inbound-documents/{documentId}/business-statuses)'));

const businessStatusGet = Command.make(
  'get',
  {
    documentId: documentIdArgument,
    businessStatusId: Argument.String('businessStatusId').pipe(Argument.withDescription('UUID of the business status')),
  },
  ({ documentId, businessStatusId }) => call(Flowin.getPeppolInboundDocumentBusinessStatus({ businessStatusId, documentId }))
).pipe(
  Command.withDescription(
    'Get one business status of an inbound document (GET /peppol/inbound-documents/{documentId}/business-statuses/{businessStatusId})'
  )
);

const businessStatuses = Command.make('business-statuses').pipe(
  Command.withDescription('Business statuses reported for an inbound Peppol document'),
  Command.withSubcommands([businessStatusList, businessStatusGet])
);

const inboundDocuments = Command.make('inbound-documents').pipe(
  Command.withDescription('Inbound Peppol documents received through Flowin'),
  Command.withSubcommands([inboundList, inboundGet, businessStatuses])
);

/**
 * @description The `peppol` command group.
 */
export const peppolCommand = Command.make('peppol').pipe(
  Command.withDescription('Peppol: registrations, outbound and inbound documents'),
  Command.withSubcommands([registrations, outboundInvoice, outboundCreditNote, outboundDocuments, inboundDocuments])
);
