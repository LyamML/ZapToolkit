import { CsvWorkshop, type OpenProgress } from '../engines/csv/CsvWorkshop';
import { CsvWorkshopError } from '../engines/csv/CsvWorkshopError';
import type { CsvFailure, CsvRequest, CsvResponse, CsvResults } from './csvWorkshopProtocol';

/**
 * Runs inside the CSV workshop's Web Worker and keeps its table for the whole page
 * (question 18). Unlike the other hosts it never asks to be stopped: each operation stops by
 * itself past its time (E5), so the file stays open. Only results and failure codes cross
 * back, never a stack trace nor the content of a cell.
 */
export class CsvWorkshopWorkerHost {
  constructor(private readonly workshop = new CsvWorkshop()) {}

  handle(
    request: CsvRequest,
    progress: (progress: OpenProgress) => void = () => undefined,
  ): CsvResponse {
    try {
      return { id: request.id, ok: true, result: this.run(request, progress) };
    } catch (error) {
      return { id: request.id, ok: false, failure: failureOf(error) };
    }
  }

  private run(
    request: CsvRequest,
    progress: (progress: OpenProgress) => void,
  ): CsvResults[CsvRequest['type']] {
    const { workshop } = this;
    // Any request but an opening or its « Annuler » means the page shows the new table.
    if (request.type !== 'open' && request.type !== 'restore') workshop.forgetPrevious();
    switch (request.type) {
      case 'open':
        return workshop.openTable(request.source, request.settings, progress);
      case 'reread':
        return workshop.reread(request.settings, progress);
      case 'view':
        return workshop.setView(request.query);
      case 'window':
        return workshop.window(request.from, request.count, request.columnFrom, request.columnTo);
      case 'cell':
        return workshop.cellValue(request.row, request.column);
      case 'locate':
        return workshop.positionOf(request.row);
      case 'guarded':
        return workshop.guardedCount(request.viewOnly);
      case 'save':
        return workshop.save(request.request);
      case 'save-file':
        return workshop.saveFile(request.request);
      case 'restore':
        return workshop.restorePrevious();
      case 'close':
        workshop.close();
        return null;
    }
  }
}

/** The buffers a response moves to the page instead of copying them: a saved file's bytes. */
export function transferOf(response: CsvResponse): Transferable[] {
  if (!response.ok || response.result === null || typeof response.result !== 'object') return [];
  return 'bytes' in response.result ? [response.result.bytes.buffer] : [];
}

function failureOf(error: unknown): CsvFailure {
  if (error instanceof CsvWorkshopError) {
    return { code: error.code, details: error.details };
  }
  return { code: 'worker-failed' };
}
