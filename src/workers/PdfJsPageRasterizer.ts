import type {
  PageViewport,
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

import type { Matrix } from '../engines/pdf/content/Geometry';
import {
  rasterSize,
  type PageRaster,
  type PageRasterizer,
  type RasterLimits,
  type RasterSize,
} from '../engines/pdf/redact/PageRaster';

/** pdf.js `AnnotationMode.ENABLE`: annotations drawn from their appearance (spec § 3). */
const ANNOTATIONS_DRAWN = 1;

export interface PdfJsRasterizerOptions {
  /**
   * Where pdf.js finds the outlines of the 14 standard fonts, served by Zap. Without it, text
   * in a font the PDF does not embed (Helvetica…) may be missing from the drawn page.
   */
  readonly standardFontDataUrl?: string;
}

/**
 * Draws the pages of the document being redacted with pdf.js, in the worker, onto an
 * `OffscreenCanvas` (spec § 3): upright (the page keeps its `/Rotate`), the crop box at the
 * resolution `rasterScale` allows, annotations and form values drawn, on white. pdf.js only
 * draws: it never writes the file (`saveDocument()` would keep the old text, § 4.1).
 */
export class PdfJsPageRasterizer implements PageRasterizer {
  private constructor(
    private readonly task: PDFDocumentLoadingTask,
    private readonly document: PDFDocumentProxy,
  ) {}

  static async open(
    file: Uint8Array,
    options: PdfJsRasterizerOptions = {},
  ): Promise<PdfJsPageRasterizer> {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const task = pdfjs.getDocument({
      data: file.slice(),
      enableXfa: false,
      // No FontFace in a worker: glyphs are drawn as paths.
      disableFontFace: true,
      useSystemFonts: false,
      isOffscreenCanvasSupported: true,
      stopAtErrors: false,
      ...(options.standardFontDataUrl === undefined
        ? {}
        : { standardFontDataUrl: options.standardFontDataUrl }),
    });
    return new PdfJsPageRasterizer(task, await task.promise);
  }

  async render(page: number, limits: RasterLimits): Promise<PageRaster> {
    const proxy = await this.document.getPage(page + 1);
    try {
      const unit = proxy.getViewport({ scale: 1, rotation: 0 });
      // The size is checked before the canvas exists: a crafted page cannot ask for memory.
      const size = rasterSize(unit.width, unit.height, limits);
      if (size === undefined) {
        throw new Error('The page is too large to draw');
      }
      const viewport = proxy.getViewport({ scale: size.scale, rotation: 0 });
      const rgba = await this.draw(proxy, viewport, size);
      const [a = size.scale, b = 0, c = 0, d = -size.scale, e = 0, f = 0] = viewport.transform;
      const transform: Matrix = [a, b, c, d, e, f];
      return { width: size.width, height: size.height, rgba, transform, dpi: size.scale * 72 };
    } finally {
      proxy.cleanup();
    }
  }

  /** The pixels of a page; the canvas is let go as soon as they are read. */
  private async draw(
    proxy: PDFPageProxy,
    viewport: PageViewport,
    size: RasterSize,
  ): Promise<Uint8ClampedArray> {
    const canvas = new OffscreenCanvas(size.width, size.height);
    try {
      // pdf.js draws on an OffscreenCanvas as on a DOM canvas; its types only name the latter.
      await proxy.render({
        canvas: canvas as unknown as HTMLCanvasElement,
        viewport,
        annotationMode: ANNOTATIONS_DRAWN,
        background: 'rgb(255, 255, 255)',
      }).promise;
      const context = canvas.getContext('2d');
      if (context === null) {
        throw new Error('No 2D context');
      }
      return context.getImageData(0, 0, size.width, size.height).data;
    } finally {
      // A canvas of no size frees its pixels now, not when the collector runs.
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  async close(): Promise<void> {
    await this.task.destroy();
  }
}
