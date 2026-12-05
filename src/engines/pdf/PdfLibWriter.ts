import { PDFDocument, degrees, type PDFPage } from '@cantoo/pdf-lib';

import { PdfError } from './PdfError';
import type { PageSequence } from './PageSequence';
import type { PdfSource, PdfWriter } from './PdfSource';

/**
 * Builds a new PDF from the pages of a sequence, with pdf-lib.
 *
 * The output starts from a blank document: the metadata of the sources (title, author,
 * software, dates) is never copied over (secure by default).
 */
export class PdfLibWriter implements PdfWriter {
  async write(sources: readonly PdfSource[], sequence: PageSequence): Promise<Uint8Array> {
    if (sequence.isEmpty) {
      throw new PdfError('empty-sequence', 'There is no page to write');
    }
    try {
      const output = await PDFDocument.create({ updateMetadata: false });
      const copies = await this.copyPages(output, sources, sequence);
      for (const page of sequence.pages) {
        const copy = copies.get(page.origin)?.shift();
        if (copy === undefined) {
          throw new Error(`Page ${page.origin} was not copied`);
        }
        const added = output.addPage(copy);
        added.setRotation(degrees((copy.getRotation().angle + page.rotation.degrees) % 360));
      }
      return await output.save();
    } catch (error) {
      throw new PdfError('write-failed', 'The PDF could not be written', { cause: error });
    }
  }

  /**
   * Copies each page as many times as the sequence uses it, listed by origin in the order
   * of the sequence: two copies of a page are two page objects, so each keeps its rotation.
   */
  private async copyPages(
    output: PDFDocument,
    sources: readonly PdfSource[],
    sequence: PageSequence,
  ): Promise<Map<string, PDFPage[]>> {
    const copies = new Map<string, PDFPage[]>();
    for (const sourceId of sequence.sourceIds()) {
      const source = sources.find((candidate) => candidate.id === sourceId);
      if (source === undefined) {
        throw new Error(`Unknown source ${sourceId}`);
      }
      const document = await PDFDocument.load(source.bytes, { updateMetadata: false });
      const pages = sequence.pages.filter((page) => page.sourceId === sourceId);
      const copied = await output.copyPages(
        document,
        pages.map((page) => page.pageIndex),
      );
      pages.forEach((page, index) => {
        const copy = copied[index];
        if (copy !== undefined) {
          copies.set(page.origin, [...(copies.get(page.origin) ?? []), copy]);
        }
      });
    }
    return copies;
  }
}
