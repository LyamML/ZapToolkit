/// <reference lib="webworker" />
import { BrowserJpegCodec } from './pdfEditBrowser';
import type {
  PdfRedactRequest,
  PdfRedactResponse,
  RedactProgressMessage,
} from './pdfRedactProtocol';
import { PdfJsPageRasterizer } from './PdfJsPageRasterizer';
import { PdfJsTextReader } from './PdfJsTextReader';
import { PdfRedactWorkerHost } from './PdfRedactWorkerHost';
import type { WorkerStarted } from './RequestWorkerClient';

/**
 * Where pdf.js finds the outlines of the 14 standard fonts. Left unset until the licence of
 * the font files is settled (owner decision pending): a font the PDF does not embed may then
 * be drawn without its text. One constant to change.
 */
const STANDARD_FONT_DATA_URL = undefined as string | undefined;

const host = new PdfRedactWorkerHost({
  openRasterizer: (bytes) =>
    PdfJsPageRasterizer.open(
      bytes,
      STANDARD_FONT_DATA_URL === undefined ? {} : { standardFontDataUrl: STANDARD_FONT_DATA_URL },
    ),
  jpeg: new BrowserJpegCodec(),
  reader: new PdfJsTextReader(),
});

// Requests run one after the other: a redaction never meets a document being reopened.
let queue: Promise<void> = Promise.resolve();

self.addEventListener('message', (event: MessageEvent<PdfRedactRequest>) => {
  const request = event.data;
  queue = queue.then(async () => {
    const started: WorkerStarted = { id: request.id, kind: 'started' };
    self.postMessage(started);
    const response: PdfRedactResponse = await host.handle(request, (progress) => {
      const message: RedactProgressMessage = { id: request.id, kind: 'progress', progress };
      self.postMessage(message);
    });
    if (response.ok && request.type === 'redact' && 'bytes' in response.result) {
      // The file moves to the page rather than being copied.
      self.postMessage(response, [response.result.bytes]);
    } else {
      self.postMessage(response);
    }
  });
});
