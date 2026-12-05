// @vitest-environment node
import { PDFDocument, degrees } from '@cantoo/pdf-lib';

import { PageSelection } from './PageSelection';
import { PageSequence } from './PageSequence';
import { PdfError } from './PdfError';
import { PdfLibWriter } from './PdfLibWriter';
import type { PdfSource } from './PdfSource';
import { makePdf } from './testing';

const writer = new PdfLibWriter();

async function source(
  id: string,
  pageCount: number,
  firstWidth: number,
  extra = {},
): Promise<PdfSource> {
  return {
    id,
    name: `${id}.pdf`,
    pageCount,
    bytes: await makePdf(pageCount, { firstWidth, ...extra }),
  };
}

async function pagesOf(bytes: Uint8Array): Promise<{ width: number; rotation: number }[]> {
  const document = await PDFDocument.load(bytes);
  return document.getPages().map((page) => ({
    width: page.getWidth(),
    rotation: page.getRotation().angle,
  }));
}

describe('PdfLibWriter', () => {
  it('merges two documents in the order of the sequence', async () => {
    const a = await source('a', 2, 100);
    const b = await source('b', 2, 200);
    const sequence = PageSequence.fromSource('b', 2)
      .append(PageSequence.fromSource('a', 2))
      .move(3, 0);

    const pages = await pagesOf(await writer.write([a, b], sequence));

    expect(pages.map((page) => page.width)).toEqual([101, 200, 201, 100]);
  });

  it('applies the rotation added by the user on top of the original one', async () => {
    const original = await PDFDocument.create();
    original.addPage([100, 200]).setRotation(degrees(90));
    original.addPage([101, 200]);
    const a: PdfSource = { id: 'a', name: 'a.pdf', pageCount: 2, bytes: await original.save() };
    const sequence = PageSequence.fromSource('a', 2).rotate(PageSelection.all(2), 1);

    const pages = await pagesOf(await writer.write([a], sequence));

    expect(pages.map((page) => page.rotation)).toEqual([180, 90]);
  });

  it('can use the same page twice', async () => {
    const a = await source('a', 1, 100);
    const sequence = PageSequence.fromSource('a', 1).append(PageSequence.fromSource('a', 1));

    expect(await pagesOf(await writer.write([a], sequence))).toHaveLength(2);
  });

  it('rotates one copy of a page without turning the other', async () => {
    const a = await source('a', 1, 100);
    const sequence = PageSequence.fromSource('a', 1)
      .duplicate(PageSelection.of([0]))
      .rotate(PageSelection.of([1]), 1);

    expect(await pagesOf(await writer.write([a], sequence))).toEqual([
      { width: 100, rotation: 0 },
      { width: 100, rotation: 90 },
    ]);
  });

  it('does not carry over the metadata of the sources', async () => {
    const a = await source('a', 1, 100, { title: 'Secret plan', author: 'Jane Doe' });

    const result = await PDFDocument.load(
      await writer.write([a], PageSequence.fromSource('a', 1)),
      {
        updateMetadata: false,
      },
    );

    expect(result.getTitle()).toBeUndefined();
    expect(result.getAuthor()).toBeUndefined();
    expect(result.getProducer()).toBeUndefined();
    expect(result.getCreator()).toBeUndefined();
  });

  it('refuses to write an empty sequence', async () => {
    await expect(writer.write([], PageSequence.empty())).rejects.toMatchObject({
      code: 'empty-sequence',
    });
  });

  it('fails cleanly when a page refers to an unknown source', async () => {
    const error = await writer
      .write([], PageSequence.fromSource('ghost', 1))
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PdfError);
    expect((error as PdfError).code).toBe('write-failed');
  });

  it('fails cleanly when a source cannot be read', async () => {
    const broken: PdfSource = { id: 'a', name: 'a.pdf', pageCount: 1, bytes: new Uint8Array([1]) };

    await expect(writer.write([broken], PageSequence.fromSource('a', 1))).rejects.toMatchObject({
      code: 'write-failed',
    });
  });
});
