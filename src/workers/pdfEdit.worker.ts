/// <reference lib="webworker" />
import { BrowserJpegCodec, liberationFromSite } from './pdfEditBrowser';
import type { PdfEditRequest } from './pdfEditProtocol';
import { PdfJsTextReader } from './PdfJsTextReader';
import { PdfEditWorkerHost } from './PdfEditWorkerHost';
import type { WorkerStarted } from './RequestWorkerClient';

const host = new PdfEditWorkerHost(
  liberationFromSite(self.location.origin),
  new BrowserJpegCodec(),
  () => new Date(),
  new PdfJsTextReader(),
);

// Requests run one after the other: a save never meets a document being reopened.
let queue: Promise<void> = Promise.resolve();

self.addEventListener('message', (event: MessageEvent<PdfEditRequest>) => {
  const request = event.data;
  queue = queue.then(async () => {
    const started: WorkerStarted = { id: request.id, kind: 'started' };
    self.postMessage(started);
    const response = await host.handle(request);
    if (response.ok && request.type === 'save' && 'bytes' in response.result) {
      // The file moves to the page rather than being copied.
      self.postMessage(response, [response.result.bytes]);
    } else {
      self.postMessage(response);
    }
  });
});
