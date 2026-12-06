/** Reads the text of pages as an independent reader (pdf.js in the browser) sees it. */
export interface PageTextReader {
  /** The text of each page asked for, in the order asked. */
  read(file: Uint8Array, pages: readonly number[]): Promise<readonly string[]>;
}

/** What one page lost and gained, for the independent check. */
export interface PageTextChange {
  readonly page: number;
  /** Texts taken out of the page (each run of removed glyphs). */
  readonly removed: readonly string[];
  /** Texts Zap wrote on the page. */
  readonly added: readonly string[];
}

/** Pieces shorter than this are too common for a reliable count. */
const MIN_PIECE = 3;

function compact(text: string): string {
  return text.replace(/\s+/gu, '');
}

function countOf(haystack: string, needle: string): number {
  let count = 0;
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
    count += 1;
  }
  return count;
}

/**
 * Whether a removed text is still on its page, as another reader extracts it (spec § 6.2).
 * Words are counted rather than placed: after the save, a removed piece may appear only as
 * often as it did before, less the times Zap removed it, plus the times Zap wrote it.
 */
export function textLeft(before: string, after: string, change: PageTextChange): boolean {
  const was = compact(before);
  const is = compact(after);
  const removed = change.removed.map(compact);
  const added = change.added.map(compact);
  const pieces = new Set(removed.filter((piece) => Array.from(piece).length >= MIN_PIECE));
  for (const piece of pieces) {
    const taken = removed.reduce((sum, text) => sum + countOf(text, piece), 0);
    const written = added.reduce((sum, text) => sum + countOf(text, piece), 0);
    const allowed = Math.max(0, countOf(was, piece) - taken) + written;
    if (countOf(is, piece) > allowed) {
      return true;
    }
  }
  return false;
}
