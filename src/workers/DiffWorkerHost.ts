import { JsonDiffer } from '../engines/diff/JsonDiff';
import { TextDiffer } from '../engines/diff/TextDiff';
import type { DiffOutcome, DiffRequest, DiffResponse } from './diffProtocol';

/**
 * Runs inside the diff checker's Web Worker: comparing two long texts never freezes the
 * page, which stops the worker past its time limit. Only results and failure codes cross
 * back, never a stack trace nor the texts.
 */
export class DiffWorkerHost {
  handle(request: DiffRequest): DiffResponse {
    try {
      return { id: request.id, ok: true, result: this.#compare(request) };
    } catch {
      return { id: request.id, ok: false, failure: { code: 'worker-failed' } };
    }
  }

  #compare(request: DiffRequest): DiffOutcome {
    if (request.mode === 'json') {
      return { mode: 'json', diff: new JsonDiffer().compare(request.old, request.new) };
    }
    return { mode: 'text', diff: new TextDiffer(request.options).diff(request.old, request.new) };
  }
}
