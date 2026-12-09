import type { RedactionProgress } from '../engines/pdf/redact/RedactionWriter';
import type {
  PdfRedactFailure,
  PdfRedactRequestBody,
  PdfRedactRequestType,
  PdfRedactResults,
  PdfRedactWorkerMessage,
  RedactedFile,
} from './pdfRedactProtocol';
import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';
import type { RedactionPlan } from '../engines/pdf/redact/RedactionPlan';

export type PdfRedactWorkerPort = RequestWorkerPort<PdfRedactWorkerMessage>;

/** A request that did not give a result; the page turns its failure into a sentence. */
export class PdfRedactWorkerError extends Error {
  constructor(readonly failure: PdfRedactFailure) {
    super(`PDF redaction worker: ${failure.code}`);
  }
}

/** Time limits of spec § 5, in milliseconds. */
export const REDACT_TIME_LIMITS = {
  /** Reading a file, the search of its text. */
  open: 20_000,
  search: 5_000,
  /** Before the first page is drawn: loading and reading the whole file. */
  redact: 60_000,
  /** One page turned into an image. */
  page: 10_000,
  /** The whole pass. */
  total: 10 * 60_000,
  /** Reading the written file again and checking it. */
  verification: 60_000,
} as const;

export type RedactTimeLimits = typeof REDACT_TIME_LIMITS;

/**
 * Talks to the redaction Web Worker. A pass that overruns any of its limits (10 s a page,
 * 10 minutes in all, 60 s of verification) is stopped by ending the worker, the only way to
 * end a parse stuck on a crafted file.
 */
export class PdfRedactWorkerClient extends RequestWorkerClient<
  PdfRedactRequestBody,
  PdfRedactResults,
  PdfRedactFailure
> {
  private sink: ((progress: RedactionProgress) => void) | undefined;
  private passStarted = 0;

  constructor(
    startWorker: () => PdfRedactWorkerPort,
    limits: RedactTimeLimits = REDACT_TIME_LIMITS,
    private readonly now: () => number = () => Date.now(),
  ) {
    super({
      startWorker,
      limits: {
        open: limits.open,
        search: limits.search,
        redact: limits.redact,
      } satisfies Record<PdfRedactRequestType, number>,
      failure: (failure) => failure,
      error: (failure) => new PdfRedactWorkerError(failure),
      onProgress: (_type, progress) => {
        const known = progress as RedactionProgress;
        this.sink?.(known);
        const left = limits.total - (this.now() - this.passStarted);
        const step = known.phase === 'verifying' ? limits.verification : limits.page;
        // The pass never runs past its total, whatever its steps are allowed.
        return Math.max(1, Math.min(step, left));
      },
    });
  }

  /** Redacts the open document; `progress` hears which page is being drawn, then the check. */
  async redact(
    plan: RedactionPlan,
    progress: (progress: RedactionProgress) => void,
  ): Promise<RedactedFile> {
    this.sink = progress;
    this.passStarted = this.now();
    try {
      return await this.request({ type: 'redact', plan });
    } finally {
      this.sink = undefined;
    }
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): PdfRedactWorkerClient {
    return new PdfRedactWorkerClient(
      () => new Worker(new URL('./pdfRedact.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
