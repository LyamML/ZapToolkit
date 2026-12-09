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
 * Where pdf.js finds the outlines of the 14 standard fonts, so that a font the PDF does not
 * embed is drawn the same on every machine instead of with whatever the system falls back to.
 * The folder holds pdf.js's Foxit files (BSD) and Liberation Sans 2.1.5 (OFL), served by Zap.
 */
const STANDARD_FONT_DATA_URL = new URL('/fonts/pdf-standard/', self.location.origin).href;

const host = new PdfRedactWorkerHost({
  openRasterizer: (bytes) =>
    PdfJsPageRasterizer.open(bytes, { standardFontDataUrl: STANDARD_FONT_DATA_URL }),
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
