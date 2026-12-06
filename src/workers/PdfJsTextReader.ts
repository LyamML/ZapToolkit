import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

import type { PageTextReader } from '../engines/pdf/edit/TextCheck';

/**
 * The text of pages as pdf.js extracts it: the independent check of spec § 6.2, run in the
 * editor's worker after each save. pdf.js is loaded only then, with no script and no XFA.
 */
export class PdfJsTextReader implements PageTextReader {
  async read(file: Uint8Array, pages: readonly number[]): Promise<readonly string[]> {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const task = pdfjs.getDocument({
      data: file.slice(),
      enableXfa: false,
      disableFontFace: true,
      useSystemFonts: false,
    });
    const document = await task.promise;
    try {
      const texts: string[] = [];
      for (const index of pages) {
        const page = await document.getPage(index + 1);
        const content = await page.getTextContent();
        texts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
      }
      return texts;
    } finally {
      await task.destroy();
    }
  }
}
