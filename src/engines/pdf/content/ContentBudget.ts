import { PdfContentLimitError } from '../pdfObjects';

/** Limits of one page scan (spec § 7, Tampering and Denial of service). */
export interface PageLimits {
  readonly bytes: number;
  readonly operations: number;
  readonly glyphs: number;
}

export const PAGE_LIMITS: PageLimits = {
  /** Decoded bytes of the page content and of every XObject it draws. */
  bytes: 256 * 1024 * 1024,
  /** Operations run, XObjects counted each time they are drawn. */
  operations: 4_000_000,
  glyphs: 1_000_000,
};

/**
 * What a page scan has spent: a page that draws one XObject thousands of times, or whose
 * streams decode to gigabytes, stops with an error instead of freezing the tab.
 */
export class ContentBudget {
  private bytes = 0;
  private operations = 0;
  private glyphs = 0;

  constructor(private readonly limits: PageLimits = PAGE_LIMITS) {}

  /** The decoded size a new stream may still take. */
  get bytesLeft(): number {
    return this.limits.bytes - this.bytes;
  }

  spendBytes(count: number): void {
    this.bytes += count;
    if (this.bytes > this.limits.bytes) {
      throw new PdfContentLimitError('The page content decodes past the limit');
    }
  }

  spendOperations(count: number): void {
    this.operations += count;
    if (this.operations > this.limits.operations) {
      throw new PdfContentLimitError('The page runs too many operations');
    }
  }

  spendGlyph(): void {
    this.glyphs += 1;
    if (this.glyphs > this.limits.glyphs) {
      throw new PdfContentLimitError('The page draws too many glyphs');
    }
  }
}
