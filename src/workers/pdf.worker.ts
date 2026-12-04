/// <reference lib="webworker" />
import { ZipBundle } from '../engines/archive/ZipBundle';
import { PdfLibReader } from '../engines/pdf/PdfLibReader';
import { PdfLibWriter } from '../engines/pdf/PdfLibWriter';
import type { PdfRequest } from './pdfProtocol';
import { PdfWorkerHost } from './PdfWorkerHost';

const host = new PdfWorkerHost(new PdfLibReader(), new PdfLibWriter(), new ZipBundle());

self.addEventListener('message', (event: MessageEvent<PdfRequest>) => {
  void host.handle(event.data).then(({ response, transfer }) => {
    self.postMessage(response, { transfer });
  });
});
