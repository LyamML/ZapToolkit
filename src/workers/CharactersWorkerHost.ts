import { TextCleaner } from '../engines/unicode/TextCleaner';
import { TextInspector } from '../engines/unicode/TextInspector';
import type { CharactersRequest, CharactersResponse } from './charactersProtocol';

/**
 * Runs inside the character inspector's Web Worker: a text of a megabyte is read there, so the
 * page never freezes. Only results and failure codes cross back, never a stack trace nor the
 * text.
 */
export class CharactersWorkerHost {
  constructor(
    private readonly inspector = new TextInspector(),
    private readonly cleaner = new TextCleaner(),
  ) {}

  handle(request: CharactersRequest): CharactersResponse {
    try {
      return request.type === 'inspect'
        ? { id: request.id, ok: true, result: this.inspector.analyse(request.text) }
        : { id: request.id, ok: true, result: this.cleaner.apply(request.text, request.action) };
    } catch {
      return { id: request.id, ok: false, failure: { code: 'worker-failed' } };
    }
  }
}

/** The buffer of an analysis that can move to the page without a copy. */
export function transferablesOf(response: CharactersResponse): ArrayBuffer[] {
  if (!response.ok || !('starts' in response.result)) return [];
  const { buffer } = response.result.starts;
  return buffer instanceof ArrayBuffer ? [buffer] : [];
}
