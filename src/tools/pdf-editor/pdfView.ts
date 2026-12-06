import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
  type RenderTask,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

import type { ViewTransform } from './geometry';

/** Size of a page at 100 %, in CSS pixels, as pdf.js shows it (crop box and rotation). */
export interface PageFrame {
  readonly width: number;
  readonly height: number;
}

/** Draws the pages of the open document. A fake stands in for it in component tests. */
export interface PdfView {
  load(bytes: Uint8Array): Promise<readonly PageFrame[]>;
  /** Draws a page into the canvas at a scale; returns the PDF-to-CSS transform. */
  render(page: number, canvas: HTMLCanvasElement, scale: number): Promise<ViewTransform>;
  /** The PDF-to-CSS transform of a page at a scale, without drawing. */
  transform(page: number, scale: number): Promise<ViewTransform>;
  close(): void;
}

/** Spec § 5: a page is drawn with 16 Mpx at most; past that, it gets blurry rather than heavy. */
const MAX_PIXELS = 16_000_000;

/**
 * pdf.js, served from our own domain (no CDN), with no script and no XFA (pdf.js 6 has no eval
 * path at all). It only draws: the edited file is always written by pdf-lib in the worker, never by pdf.js
 * (`saveDocument` would add a revision that keeps the old text).
 */
export class PdfJsView implements PdfView {
  private task: PDFDocumentLoadingTask | undefined;
  private document: PDFDocumentProxy | undefined;
  /** The drawing in progress in each canvas: a new one stops it (pdf.js refuses two at once). */
  private readonly drawing = new WeakMap<HTMLCanvasElement, RenderTask>();

  constructor() {
    GlobalWorkerOptions.workerSrc = workerUrl;
  }

  async load(bytes: Uint8Array): Promise<readonly PageFrame[]> {
    this.close();
    this.task = getDocument({
      data: bytes.slice(),
      enableXfa: false,
      stopAtErrors: false,
    });
    const document = await this.task.promise;
    this.document = document;
    const frames: PageFrame[] = [];
    for (let index = 1; index <= document.numPages; index += 1) {
      const viewport = (await document.getPage(index)).getViewport({ scale: 1 });
      frames.push({ width: viewport.width, height: viewport.height });
    }
    return frames;
  }

  async render(page: number, canvas: HTMLCanvasElement, scale: number): Promise<ViewTransform> {
    const proxy = await this.page(page);
    const viewport = proxy.getViewport({ scale });
    const wanted = window.devicePixelRatio || 1;
    const ratio = Math.min(wanted, Math.sqrt(MAX_PIXELS / (viewport.width * viewport.height)));
    const drawn = proxy.getViewport({ scale: scale * ratio });
    const previous = this.drawing.get(canvas);
    if (previous !== undefined) {
      previous.cancel();
      await previous.promise.catch(() => undefined);
    }
    canvas.width = Math.floor(drawn.width);
    canvas.height = Math.floor(drawn.height);
    const task = proxy.render({ canvas, viewport: drawn });
    this.drawing.set(canvas, task);
    await task.promise;
    return viewport.transform as unknown as ViewTransform;
  }

  async transform(page: number, scale: number): Promise<ViewTransform> {
    const proxy = await this.page(page);
    return proxy.getViewport({ scale }).transform as unknown as ViewTransform;
  }

  close(): void {
    const task = this.task;
    this.task = undefined;
    this.document = undefined;
    void task?.destroy().catch(() => undefined);
  }

  private async page(index: number): Promise<Awaited<ReturnType<PDFDocumentProxy['getPage']>>> {
    if (this.document === undefined) {
      throw new Error('No document');
    }
    return this.document.getPage(index + 1);
  }
}
