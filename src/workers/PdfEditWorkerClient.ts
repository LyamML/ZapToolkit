import type {
  PdfEditFailure,
  PdfEditRequestBody,
  PdfEditRequestType,
  PdfEditResults,
  PdfEditWorkerMessage,
} from './pdfEditProtocol';
import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';

export type PdfEditWorkerPort = RequestWorkerPort<PdfEditWorkerMessage>;

/** A request that did not give a result; the page turns its failure into a sentence. */
export class PdfEditWorkerError extends Error {
  constructor(readonly failure: PdfEditFailure) {
    super(`PDF editor worker: ${failure.code}`);
  }
}

/** Time limits of spec § 5: opening 20 s, a word 2 s, saving 60 s. */
export const PDF_EDIT_TIME_LIMITS: Readonly<Record<PdfEditRequestType, number>> = {
  open: 20_000,
  words: 2_000,
  check: 5_000,
  search: 10_000,
  save: 60_000,
};

/** Talks to the PDF editor's Web Worker; one request of each kind at a time. */
export class PdfEditWorkerClient extends RequestWorkerClient<
  PdfEditRequestBody,
  PdfEditResults,
  PdfEditFailure
> {
  constructor(
    startWorker: () => PdfEditWorkerPort,
    limits: Readonly<Record<PdfEditRequestType, number>> = PDF_EDIT_TIME_LIMITS,
  ) {
    super({
      startWorker,
      limits,
      failure: (failure) => failure,
      error: (failure) => new PdfEditWorkerError(failure),
    });
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): PdfEditWorkerClient {
    return new PdfEditWorkerClient(
      () => new Worker(new URL('./pdfEdit.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
