import { getDocument, GlobalWorkerOptions, type PDFDocumentLoadingTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

import { TaskQueue } from '../../engines/shared/TaskQueue';

/** Draws page previews. A fake stands in for it in component tests. */
export interface ThumbnailRenderer {
  render(sourceId: string, file: Blob, pageIndex: number, canvas: HTMLCanvasElement): Promise<void>;
  forget(sourceId: string): void;
}

const THUMBNAIL_WIDTH = 240;
const MAX_PARALLEL_RENDERS = 4;

/**
 * Renders previews with pdf.js, served from our own domain (no CDN).
 * pdf.js 6 has no `eval` path at all; XFA forms are off. Pages are drawn into a canvas,
 * never inserted as HTML. Renders run a few at a time so a long document stays smooth.
 */
export class PdfJsThumbnails implements ThumbnailRenderer {
  private readonly documents = new Map<string, Promise<PDFDocumentLoadingTask>>();
  private readonly queue = new TaskQueue(MAX_PARALLEL_RENDERS);

  constructor() {
    GlobalWorkerOptions.workerSrc = workerUrl;
  }

  render(
    sourceId: string,
    file: Blob,
    pageIndex: number,
    canvas: HTMLCanvasElement,
  ): Promise<void> {
    return this.queue.run(async () => {
      const document = await (await this.open(sourceId, file)).promise;
      const page = await document.getPage(pageIndex + 1);
      const scale = THUMBNAIL_WIDTH / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale: scale * window.devicePixelRatio });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await page.render({ canvas, viewport }).promise;
      page.cleanup();
    });
  }

  forget(sourceId: string): void {
    const task = this.documents.get(sourceId);
    this.documents.delete(sourceId);
    void task?.then((loading) => loading.destroy()).catch(() => undefined);
  }

  private open(sourceId: string, file: Blob): Promise<PDFDocumentLoadingTask> {
    let task = this.documents.get(sourceId);
    if (task === undefined) {
      task = file
        .arrayBuffer()
        .then((buffer) => getDocument({ data: new Uint8Array(buffer), enableXfa: false }));
      this.documents.set(sourceId, task);
    }
    return task;
  }
}
