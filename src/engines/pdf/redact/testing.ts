import { PDFDocument, PDFName, type PDFRef } from '@cantoo/pdf-lib';

import type { PageTextReader } from '../edit/TextCheck';
import { RemovalVerifier } from '../edit/RemovalVerifier';
import { scanPage } from '../content/PageContent';
import type { PdfFont } from '../fonts/PdfFont';
import {
  pixelBox,
  rasterScale,
  type PageRaster,
  type PageRasterizer,
  type RasterLimits,
} from './PageRaster';
import { PdfRedactDocument } from './PdfRedactDocument';

/**
 * Test helpers for the redaction engine: files made for Zap's tests, rasterizers that stand in
 * for pdf.js (which does the real drawing in the worker) and a text reader that does too.
 */

/** Small resolution for tests: pages draw fast, the rules stay the same. */
export const TEST_LIMITS: RasterLimits = { dpi: 36, maxPixels: 40_000_000, maxSide: 16_384 };

/** Grey of the boxes the test rasterizer draws where a visible glyph is. */
const GLYPH_GREY = 128;

/** Draws every page white, upright, at the scale the limits allow; `ink` marks glyphs. */
async function testRasterizer(file: Uint8Array, ink: boolean): Promise<PageRasterizer> {
  const document = await PDFDocument.load(file, { updateMetadata: false });
  const fonts = new Map<string, PdfFont>();
  return {
    render(page: number, limits: RasterLimits): Promise<PageRaster> {
      const crop = document.getPage(page).getCropBox();
      const scale = rasterScale(crop.width, crop.height, limits);
      if (scale === undefined) {
        return Promise.reject(new Error('Page too large'));
      }
      const width = Math.max(1, Math.round(crop.width * scale));
      const height = Math.max(1, Math.round(crop.height * scale));
      const raster: PageRaster = {
        width,
        height,
        rgba: new Uint8ClampedArray(width * height * 4).fill(255),
        transform: [scale, 0, 0, -scale, -crop.x * scale, (crop.y + crop.height) * scale],
        dpi: scale * 72,
      };
      if (ink) {
        const glyphs = scanPage(document.context, document.getPage(page), fonts).scan.glyphs;
        for (const glyph of glyphs.filter((placed) => !placed.invisible)) {
          const box = pixelBox(raster, glyph.box);
          for (let y = box.top; y < box.bottom; y += 1) {
            raster.rgba.fill(GLYPH_GREY, (y * width + box.left) * 4, (y * width + box.right) * 4);
          }
        }
      }
      return Promise.resolve(raster);
    },
  };
}

/**
 * Draws every page white, with a grey box where each visible glyph is: pdf.js does the real
 * drawing in the worker, the boxes are enough to tell a drawn page from a blank one.
 */
export async function whiteRasterizer(file: Uint8Array): Promise<PageRasterizer> {
  return testRasterizer(file, true);
}

/** Draws every page all white, as pdf.js does when it cannot draw a page's fonts. */
export async function blankRasterizer(file: Uint8Array): Promise<PageRasterizer> {
  return testRasterizer(file, false);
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
