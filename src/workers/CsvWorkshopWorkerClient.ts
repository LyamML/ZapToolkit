import type { OpenProgress } from '../engines/csv/CsvWorkshop';
import type {
  CsvFailure,
  CsvRequestBody,
  CsvRequestType,
  CsvResults,
  CsvWorkerMessage,
} from './csvWorkshopProtocol';
import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';

export type CsvWorkerPort = RequestWorkerPort<CsvWorkerMessage>;

/** A request that did not give a result; the page turns its failure into a sentence. */
export class CsvWorkerError extends Error {
  constructor(readonly failure: CsvFailure) {
    super(`CSV workshop worker: ${failure.code}`);
  }
}

/** The buffer of a file being opened, moved to the worker. */
function movedBytes(body: CsvRequestBody): Transferable[] {
  return body.type === 'open' && body.source.kind === 'bytes' ? [body.source.bytes.buffer] : [];
}

/**
 * No time limit stops this worker: it keeps the file (question 18), and each operation stops
 * by itself past its own time (E5). The host never says « started », so no timer runs.
 */
const NO_LIMIT = Number.POSITIVE_INFINITY;

const LIMITS: Readonly<Record<CsvRequestType, number>> = {
  open: NO_LIMIT,
  reread: NO_LIMIT,
  view: NO_LIMIT,
  window: NO_LIMIT,
  cell: NO_LIMIT,
  locate: NO_LIMIT,
  guarded: NO_LIMIT,
  save: NO_LIMIT,
  'save-file': NO_LIMIT,
  restore: NO_LIMIT,
  close: NO_LIMIT,
};

/**
 * Talks to the CSV workshop's Web Worker: one request of each kind at a time, the latest
 * wins (a quick scroll asks for one window, not twenty). The progress of an opening goes to
 * the listener. `dispose` stops the worker: the table is lost, the next request starts a
 * fresh one (« Annuler » during an opening).
 */
export class CsvWorkshopWorkerClient extends RequestWorkerClient<
  CsvRequestBody,
  CsvResults,
  CsvFailure
> {
  private listener: ((progress: OpenProgress) => void) | undefined;

  constructor(startWorker: () => CsvWorkerPort) {
    super({
      startWorker,
      limits: LIMITS,
      failure: (failure) => failure,
      // The bytes of a file go to the worker, which keeps them: the page needs no copy. No
      // request of this worker is ever started again (it has no time limit), so the moved
      // buffer is never needed twice.
      transfer: (body) => movedBytes(body as CsvRequestBody),
      error: (failure) => new CsvWorkerError(failure),
      onProgress: (_type, progress) => {
        this.listener?.(progress as OpenProgress);
        return undefined;
      },
    });
  }

  /** Where the opening of a file is, for its progress card. */
  onProgress(listener: ((progress: OpenProgress) => void) | undefined): void {
    this.listener = listener;
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): CsvWorkshopWorkerClient {
    return new CsvWorkshopWorkerClient(
      () => new Worker(new URL('./csvWorkshop.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
