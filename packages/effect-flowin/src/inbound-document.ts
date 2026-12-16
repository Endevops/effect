/**
 * @description Downloading one inbound Peppol document -- hand-written.
 *
 * The generated streaming operation (`downloadPeppolInboundDocumentStream`) delivers the response body as a `BinaryStream` next to its
 * `Content-Type`, so document bytes are never read as lossy UTF-8 text. {@link downloadPeppolInboundDocument} is the collecting form: it drains that
 * stream into one `Uint8Array`, byte-identical to what Flowin sent (PDF/`factur-x` payloads included).
 */

import * as Effect from 'effect/Effect';
import * as Stream from 'effect/Stream';

import type { DownloadPeppolInboundDocumentStreamRequest } from '#/services/flowin.ts';

import { downloadPeppolInboundDocumentStream } from '#/services/flowin.ts';

/**
 * @description One downloaded inbound Peppol document: the response's `Content-Type` (when sent) and its exact bytes.
 */
export interface PeppolInboundDocumentDownload {
  readonly contentType: string | undefined;
  readonly bytes: Uint8Array;
}

/**
 * @description Download one inbound Peppol document (optionally in a requested representation `format`) and collect its body into bytes. The metadata
 * counterpart is the generated `getPeppolInboundDocument`, which sends `Accept: application/vnd.api+json` and returns the typed JSON:API resource
 * (including `representations`); this download sends no `Accept`, as Flowin requires for document bytes.
 */
export const downloadPeppolInboundDocument = (input: DownloadPeppolInboundDocumentStreamRequest) =>
  downloadPeppolInboundDocumentStream(input).pipe(
    Effect.flatMap(document =>
      Stream.mkUint8Array(document.body).pipe(
        Effect.map(bytes => ({ bytes, contentType: document.contentType }) satisfies PeppolInboundDocumentDownload)
      )
    )
  );
