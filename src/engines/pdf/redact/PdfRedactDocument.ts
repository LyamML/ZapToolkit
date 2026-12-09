import { PDFArray, PDFDict, PDFName, type PDFDocument } from '@cantoo/pdf-lib';

import type { Rect } from '../content/Geometry';
import { scanPage } from '../content/PageContent';
import { layoutText } from '../content/TextLayout';
import { loadWithinLimits } from '../edit/PdfEditorDocument';
import type { PdfFont } from '../fonts/PdfFont';
import { arrayAt, dictAt, resolve } from '../pdfObjects';
import { searchPages, type SearchablePage, type SearchOptions, type TextHit } from './TextSearch';

/** The text of a page as the redaction tool searches it. */
export interface RedactPageText extends SearchablePage {
  /** The visible box of the page (crop box), in the space of the words. */
  readonly pageBox: Rect;
  /** No text at all, but images: a scanned page without OCR (A3). */
  readonly scanned: boolean;
}

/** What the confirmation must mention (E7, STRIDE "Repudiation"). */
export interface RedactDocumentSummary {
  readonly pageCount: number;
  /** Some page has annotations (comments, links, form widgets): they are all removed. */
  readonly annotations: boolean;
  /** The document has a form: it is removed, values stay visible on the touched pages only. */
  readonly form: boolean;
  /** A digital signature, which the redaction removes. */
  readonly signed: boolean;
}

/**
 * The document open in "Redact a PDF", inside the worker: its pages' text and the search of
 * the terms to hide (spec § 2, A1, A3). Unlike the editor, the search also reads invisible
 * text (the OCR layer of a scan): it is in the file, so it must be hidden as well.
 */
export class PdfRedactDocument {
  private readonly fonts = new Map<string, PdfFont>();
  private readonly texts = new Map<number, RedactPageText>();

  private constructor(
    readonly bytes: Uint8Array,
    private readonly document: PDFDocument,
  ) {}

  /** @throws PdfError when the file is not a readable, unencrypted PDF within the limits. */
  static async open(bytes: Uint8Array, name: string): Promise<PdfRedactDocument> {
    return new PdfRedactDocument(bytes, await loadWithinLimits(bytes, name));
  }

  get pageCount(): number {
    return this.document.getPageCount();
  }

  summary(): RedactDocumentSummary {
    const context = this.document.context;
    const acroForm = dictAt(context, this.document.catalog, 'AcroForm');
    const fields = acroForm === undefined ? undefined : arrayAt(context, acroForm, 'Fields');
    const signed = (fields?.asArray() ?? []).some((field) => {
      const dict = resolve(context, field);
      return (
        dict instanceof PDFDict &&
        dict.get(PDFName.of('FT')) === PDFName.of('Sig') &&
        dict.get(PDFName.of('V')) !== undefined
      );
    });
    const annotations = this.document.getPages().some((page) => {
      const annots = resolve(context, page.node.get(PDFName.of('Annots')));
      return annots instanceof PDFArray && annots.size() > 0;
    });
    return { pageCount: this.pageCount, annotations, form: acroForm !== undefined, signed };
  }

  /** The words and lines of a page, invisible ones included, read once. */
  text(page: number): RedactPageText {
    const known = this.texts.get(page);
    if (known !== undefined) {
      return known;
    }
    const pdfPage = this.document.getPage(page);
    const crop = pdfPage.getCropBox();
    const pageBox = { x0: crop.x, y0: crop.y, x1: crop.x + crop.width, y1: crop.y + crop.height };
    let text: RedactPageText;
    try {
      const { scan } = scanPage(this.document.context, pdfPage, this.fonts);
      // Invisible glyphs are laid out like the others: hiding them is the point here.
      const glyphs = scan.glyphs
        .filter((glyph) => glyph.text !== '')
        .map((glyph) => (glyph.invisible ? { ...glyph, invisible: false } : glyph));
      const layout = layoutText(glyphs);
      text = {
        words: layout.words,
        lines: layout.lines,
        pageBox,
        scanned: glyphs.length === 0 && scan.images.length > 0,
      };
    } catch {
      // A page Zap cannot read (past the limits, broken content): nothing to search on it.
      // It can still be redacted by hand, and the verification reads the result anyway.
      text = { words: [], lines: [], pageBox, scanned: false };
    }
    this.texts.set(page, text);
    return text;
  }

  /** Whether any page has text to search (A3). */
  hasText(): boolean {
    return this.allPages().some((page) => page.words.length > 0);
  }

  /** The occurrences of a text in the whole document (A1). @throws RedactError */
  search(query: string, options: SearchOptions): TextHit[] {
    return searchPages(this.allPages(), query, options);
  }

  private allPages(): RedactPageText[] {
    return Array.from({ length: this.pageCount }, (_, index) => this.text(index));
  }
}
