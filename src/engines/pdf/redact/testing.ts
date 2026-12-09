import { PDFDocument, PDFName, type PDFRef } from '@cantoo/pdf-lib';

import type { PageTextReader } from '../edit/TextCheck';
import { RemovalVerifier } from '../edit/RemovalVerifier';
import { rasterScale, type PageRaster, type PageRasterizer, type RasterLimits } from './PageRaster';
import { PdfRedactDocument } from './PdfRedactDocument';

/**
 * Test helpers for the redaction engine: files made for Zap's tests, a rasterizer that draws
 * pages white (pdf.js does the real drawing in the worker) and a text reader that stands in
 * for pdf.js.
 */

/** Small resolution for tests: pages draw fast, the rules stay the same. */
export const TEST_LIMITS: RasterLimits = { dpi: 36, maxPixels: 40_000_000, maxSide: 16_384 };

/** Draws every page of a file white, upright, at the scale the limits allow. */
export async function whiteRasterizer(file: Uint8Array): Promise<PageRasterizer> {
  const document = await PDFDocument.load(file, { updateMetadata: false });
  return {
    render(page: number, limits: RasterLimits): Promise<PageRaster> {
      const crop = document.getPage(page).getCropBox();
      const scale = rasterScale(crop.width, crop.height, limits);
      if (scale === undefined) {
        return Promise.reject(new Error('Page too large'));
      }
      const width = Math.max(1, Math.round(crop.width * scale));
      const height = Math.max(1, Math.round(crop.height * scale));
      return Promise.resolve({
        width,
        height,
        rgba: new Uint8ClampedArray(width * height * 4).fill(255),
        transform: [scale, 0, 0, -scale, -crop.x * scale, (crop.y + crop.height) * scale],
        dpi: scale * 72,
      });
    },
  };
}

/** The text of pages as Zap reads it, standing in for pdf.js. */
export const zapTextReader: PageTextReader = {
  async read(file: Uint8Array, pages: readonly number[]): Promise<readonly string[]> {
    const document = await PdfRedactDocument.open(file, 'check.pdf');
    return pages.map((page) =>
      document
        .text(page)
        .lines.map((line) => line.text)
        .join('\n'),
    );
  },
};

/** Times a text is found in a file, raw and in every decoded stream, Latin-1 and UTF-16BE. */
export async function occurrences(file: Uint8Array, text: string): Promise<number> {
  const latin1 = Uint8Array.from(Array.from(text, (char) => char.charCodeAt(0) & 0xff));
  const utf16 = new Uint8Array(text.length * 2);
  for (let index = 0; index < text.length; index += 1) {
    utf16[index * 2] = text.charCodeAt(index) >> 8;
    utf16[index * 2 + 1] = text.charCodeAt(index) & 0xff;
  }
  const hex = [...utf16].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  let total = 0;
  for (const needle of [latin1, utf16, new TextEncoder().encode(hex)]) {
    total += await RemovalVerifier.occurrences(file, needle);
  }
  return total;
}

export interface TextPageOptions {
  readonly size?: readonly [number, number];
  /** Adds what a case needs: metadata, annotations, extra objects… */
  readonly extra?: (document: PDFDocument, font: PDFRef) => void;
}

/** A PDF whose pages are written in Helvetica (not embedded), one content per page. */
export async function textPdf(
  contents: readonly string[],
  options: TextPageOptions = {},
): Promise<Uint8Array> {
  const document = await PDFDocument.create({ updateMetadata: false });
  const context = document.context;
  const font = context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'Type1',
      BaseFont: 'Helvetica',
      Encoding: 'WinAnsiEncoding',
    }),
  );
  for (const content of contents) {
    const page = document.addPage([...(options.size ?? [400, 400])] as [number, number]);
    page.node.set(PDFName.of('Resources'), context.obj({ Font: { F1: font } }));
    page.node.set(PDFName.of('Contents'), context.register(context.flateStream(content)));
  }
  options.extra?.(document, font);
  return document.save();
}

/** `(text) Tj` at `(x, y)` in Helvetica 12. */
export function line(text: string, x = 50, y = 300): string {
  return `BT /F1 12 Tf ${String(x)} ${String(y)} Td (${text}) Tj ET`;
}
