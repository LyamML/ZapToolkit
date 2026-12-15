import { TextStats } from '../engines/text-stats/TextStats';
import type { TextStatsRequest, TextStatsResponse } from './textStatsProtocol';

/**
 * Runs inside the text analysis Web Worker: a megabyte of text is read there, so the page never
 * freezes. Only the analysis or a failure code crosses back, never a stack trace nor the text.
 */
export class TextStatsWorkerHost {
  constructor(private readonly stats = new TextStats()) {}

  handle(request: TextStatsRequest): TextStatsResponse {
    try {
      return {
        id: request.id,
        ok: true,
        result: this.stats.analyse(request.text, request.language),
      };
    } catch {
      return { id: request.id, ok: false, failure: { code: 'worker-failed' } };
    }
  }
}
