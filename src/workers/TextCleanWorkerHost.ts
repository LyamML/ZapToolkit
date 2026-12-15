import type { CleanOptions } from '../engines/text-clean/CleanOptions';
import { previewOf } from '../engines/text-clean/CleanPreview';
import { TextCleaning } from '../engines/text-clean/TextCleaning';
import type { CleanReport, TextCleanRequest, TextCleanResponse } from './textCleanProtocol';

/** The cleaned text with its steps, and the lines it changed to show next to the text. */
export function cleanReport(
  cleaning: TextCleaning,
  text: string,
  options: CleanOptions,
): CleanReport {
  const outcome = cleaning.clean(text, options);
  return { ...outcome, preview: previewOf(text, outcome.text) };
}

/**
 * Runs inside the text cleaner's Web Worker: a megabyte of text is cleaned and compared there,
 * so the page never freezes. Only the report or a failure code crosses back, never a stack
 * trace nor the text of an error.
 */
export class TextCleanWorkerHost {
  constructor(private readonly cleaning = new TextCleaning()) {}

  handle(request: TextCleanRequest): TextCleanResponse {
    try {
      return {
        id: request.id,
        ok: true,
        result: cleanReport(this.cleaning, request.text, request.options),
      };
    } catch {
      return { id: request.id, ok: false, failure: { code: 'worker-failed' } };
    }
  }
}
