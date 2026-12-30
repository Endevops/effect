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

const registrations = /*@__PURE__*/ Command.make('registrations').pipe(
  /*@__PURE__*/ Command.withDescription('Peppol registrations of a supplier'),
  /*@__PURE__*/ Command.withSubcommands([
    Command.make('list', { supplierId: supplierIdArgument }, ({ supplierId }) => call(Flowin.getPeppolRegistrations({ supplierId }))).pipe(
      Command.withDescription('List the Peppol registrations of a supplier (GET /peppol/suppliers/{supplierId}/registrations)')
    ),
  ])
);

const outboundInvoice = /*@__PURE__*/ Command.make('outbound-invoices').pipe(
  /*@__PURE__*/ Command.withDescription('Outbound Peppol invoices sent through Flowin'),
  /*@__PURE__*/ Command.withSubcommands([
    /*@__PURE__*/ Command.make(
      'get',
      {
        supplierId: supplierIdArgument,
        invoiceId: /*@__PURE__*/ Argument.String('invoiceId').pipe(/*@__PURE__*/ Argument.withDescription('UUID of the outbound Peppol invoice')),
      },
      ({ supplierId, invoiceId }) => call(Flowin.getPeppolOutboundInvoice({ invoiceId, supplierId }))
    ).pipe(/*@__PURE__*/ Command.withDescription('Get one outbound Peppol invoice (GET /peppol/suppliers/{supplierId}/invoices/{invoiceId})')),
  ])
);

const outboundCreditNote = /*@__PURE__*/ Command.make('outbound-credit-notes').pipe(
  /*@__PURE__*/ Command.withDescription('Outbound Peppol credit notes sent through Flowin'),
  /*@__PURE__*/ Command.withSubcommands([
    /*@__PURE__*/ Command.make(
      'get',
      {
        supplierId: supplierIdArgument,
        creditNoteId: /*@__PURE__*/ Argument.String('creditNoteId').pipe(Argument.withDescription('UUID of the outbound Peppol credit note')),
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
).pipe(/*@__PURE__*/ Command.withDescription('List outbound Peppol documents whose status changed in a window (GET /peppol/documents)'));

const outboundDocuments = /*@__PURE__*/ Command.make('outbound-documents').pipe(
  /*@__PURE__*/ Command.withDescription('Outbound Peppol documents, listed by status change'),
  /*@__PURE__*/ Command.withSubcommands([outboundDocumentsList])
);

const inboundList = /*@__PURE__*/ Command.make(
  'list',
  {
    fromCreatedAt: Flag.String('from-created-at').pipe(Flag.withDescription('Only documents created at or after this date-time'), Flag.optional),
    pageNumber: /*@__PURE__*/ Flag.Int('page-number').pipe(/*@__PURE__*/ Flag.withDescription('Page number (page[number])'), Flag.optional),
    pageSize: /*@__PURE__*/ Flag.Int('page-size').pipe(/*@__PURE__*/ Flag.withDescription('Page size, 1-2000 (page[size])'), Flag.optional),
    supplierId: /*@__PURE__*/ Flag.String('supplier-id').pipe(Flag.withDescription('Only documents of this supplier (UUID)'), Flag.optional),
    technicalStatus: /*@__PURE__*/ Flag.Literals('technical-status', ['accepted', 'rejected']).pipe(
      /*@__PURE__*/ Flag.atLeast(0),
      /*@__PURE__*/ Flag.withDescription('Filter by technical status, repeatable. When absent, only accepted documents are returned')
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
).pipe(/*@__PURE__*/ Command.withDescription('List inbound Peppol documents (GET /peppol/inbound-documents)'));

const usageFailure = (message: string) => Effect.fail(CliUsageError.make({ message }));

const inboundGet = /*@__PURE__*/ Command.make(
  'get',
  {
    documentId: documentIdArgument,
    format: /*@__PURE__*/ Flag.Literals('format', [
      'bis-billing',
      'bis-self-billing',
      'si-ubl',
      'x-rechnung',
      'france-cius-ubl',
      'france-extended-ubl',
      'france-cius-cii',
      'france-extended-cii',
      'factur-x',
    ]).pipe(/*@__PURE__*/ Flag.withDescription('Representation format to download; absent returns the original document'), Flag.optional),
    metadata: /*@__PURE__*/ Flag.Boolean('metadata').pipe(
      /*@__PURE__*/ Flag.withDescription('Print the JSON:API metadata (including available representations) instead of downloading the document'),
      /*@__PURE__*/ Flag.withDefault(false)
    ),
    output: /*@__PURE__*/ Flag.String('output').pipe(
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
  /*@__PURE__*/ Command.withDescription(
    'Download one inbound Peppol document to --output, or print its metadata with --metadata (GET /peppol/inbound-documents/{documentId})'
  )
);

const businessStatusList = /*@__PURE__*/ Command.make('list', { documentId: documentIdArgument }, ({ documentId }) =>
  call(Flowin.listPeppolInboundDocumentBusinessStatuses({ documentId }))
).pipe(Command.withDescription('List the business statuses of an inbound document (GET /peppol/inbound-documents/{documentId}/business-statuses)'));

const businessStatusGet = /*@__PURE__*/ Command.make(
  'get',
  {
    documentId: documentIdArgument,
    businessStatusId: /*@__PURE__*/ Argument.String('businessStatusId').pipe(/*@__PURE__*/ Argument.withDescription('UUID of the business status')),
  },
  ({ documentId, businessStatusId }) => call(Flowin.getPeppolInboundDocumentBusinessStatus({ businessStatusId, documentId }))
).pipe(
  /*@__PURE__*/ Command.withDescription(
    'Get one business status of an inbound document (GET /peppol/inbound-documents/{documentId}/business-statuses/{businessStatusId})'
  )
);

const businessStatuses = /*@__PURE__*/ Command.make('business-statuses').pipe(
  /*@__PURE__*/ Command.withDescription('Business statuses reported for an inbound Peppol document'),
  /*@__PURE__*/ Command.withSubcommands([businessStatusList, businessStatusGet])
);

const inboundDocuments = /*@__PURE__*/ Command.make('inbound-documents').pipe(
  /*@__PURE__*/ Command.withDescription('Inbound Peppol documents received through Flowin'),
  /*@__PURE__*/ Command.withSubcommands([inboundList, inboundGet, businessStatuses])
);

/**
 * @description The `peppol` command group.
 */
export const peppolCommand = /*@__PURE__*/ Command.make('peppol').pipe(
  /*@__PURE__*/ Command.withDescription('Peppol: registrations, outbound and inbound documents'),
  /*@__PURE__*/ Command.withSubcommands([registrations, outboundInvoice, outboundCreditNote, outboundDocuments, inboundDocuments])
);
