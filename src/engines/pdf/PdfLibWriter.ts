import { PDFDocument, PageSizes, degrees, type PDFPage } from '@cantoo/pdf-lib';

import type { PageRef } from './PageRef';
import type { PageSequence } from './PageSequence';
import { PdfError } from './PdfError';
import type { PdfSource, PdfWriter } from './PdfSource';

type Size = [width: number, height: number];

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
      const pages = sequence.pages.map((page) => (page.isBlank ? undefined : take(copies, page)));
      const sizes = sequence.pages.map((page, index) => {
        const copy = pages[index];
        return copy === undefined ? undefined : shownSize(copy, page);
      });
      sequence.pages.forEach((page, index) => {
        const copy = pages[index];
        if (copy === undefined) {
          output.addPage(blankSize(sizes, index)).setRotation(degrees(page.rotation.degrees));
        } else {
          const added = output.addPage(copy);
          added.setRotation(degrees((copy.getRotation().angle + page.rotation.degrees) % 360));
        }
      });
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

function take(copies: Map<string, PDFPage[]>, page: PageRef): PDFPage {
  const copy = copies.get(page.origin)?.shift();
  if (copy === undefined) {
    throw new Error(`Page ${page.origin} was not copied`);
  }
  return copy;
}

/** The size of a page as it will be seen, once turned by its own and the user's rotation. */
function shownSize(copy: PDFPage, page: PageRef): Size {
  const { width, height } = copy.getSize();
  const turn = (copy.getRotation().angle + page.rotation.degrees) % 180;
  return turn === 0 ? [width, height] : [height, width];
}

/** A blank page takes the size of the nearest page before it, else after it, else A4. */
function blankSize(sizes: readonly (Size | undefined)[], index: number): Size {
  const before = sizes.slice(0, index).findLast((size) => size !== undefined);
  const after = sizes.slice(index + 1).find((size) => size !== undefined);
  return before ?? after ?? [...PageSizes.A4];
}
