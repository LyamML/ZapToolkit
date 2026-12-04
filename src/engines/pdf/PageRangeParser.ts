import { PdfError } from './PdfError';
import { PageSelection } from './PageSelection';

export type InvalidRangeReason = 'empty' | 'syntax' | 'zero' | 'reversed' | 'out-of-bounds';

/** A page range typed by the user cannot be read. Says why, so the UI can explain it. */
export class InvalidRangeError extends PdfError {
  constructor(
    readonly reason: InvalidRangeReason,
    /** The part of the input at fault, as typed. */
    readonly token: string,
    readonly pageCount: number,
  ) {
    super('invalid-range', `Invalid page range "${token}": ${reason}`);
  }
}

const PART_SEPARATOR = /[,;]/;
const DASHES = /[‐-―−]/g;
const PART = /^(\d*)\s*-\s*(\d*)$|^(\d+)$/;

/**
 * Reads page ranges as people type them: "1-3, 7, 10-".
 * Numbers are one-based page numbers; the result holds zero-based positions.
 */
export class PageRangeParser {
  /** All the pages of all the parts, as one selection (extract, delete). */
  parse(input: string, pageCount: number): PageSelection {
    return this.parseGroups(input, pageCount).reduce(
      (all, group) => all.union(group),
      PageSelection.empty(),
    );
  }

  /** One selection per comma-separated part, in the typed order (split by ranges). */
  parseGroups(input: string, pageCount: number): PageSelection[] {
    const parts = input
      .replace(DASHES, '-')
      .split(PART_SEPARATOR)
      .map((part) => part.trim())
      .filter((part) => part !== '');
    if (parts.length === 0) {
      throw new InvalidRangeError('empty', input, pageCount);
    }
    return parts.map((part) => this.parsePart(part, pageCount));
  }

  private parsePart(part: string, pageCount: number): PageSelection {
    const match = PART.exec(part);
    if (match === null || part === '-') {
      throw new InvalidRangeError('syntax', part, pageCount);
    }
    const [, from, to, single] = match;
    const first = single ?? (from === '' ? '1' : from);
    const last = single ?? (to === '' ? String(pageCount) : to);
    const start = Number(first);
    const end = Number(last);
    if (start === 0 || end === 0) {
      throw new InvalidRangeError('zero', part, pageCount);
    }
    if (start > end) {
      throw new InvalidRangeError('reversed', part, pageCount);
    }
    if (end > pageCount) {
      throw new InvalidRangeError('out-of-bounds', part, pageCount);
    }
    return PageSelection.span(start - 1, end - 1);
  }
}
