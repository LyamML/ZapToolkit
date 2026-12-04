// @vitest-environment node
import { PDFDocument } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';

import { ZipBundle } from '../engines/archive/ZipBundle';
import { PdfLibReader } from '../engines/pdf/PdfLibReader';
import { PdfLibWriter } from '../engines/pdf/PdfLibWriter';
import { PageSelection } from '../engines/pdf/PageSelection';
import { PageSequence } from '../engines/pdf/PageSequence';
import { makePdf } from '../engines/pdf/testing';
import type { PdfResponse } from './pdfProtocol';
import { PdfWorkerHost } from './PdfWorkerHost';

function newHost(): PdfWorkerHost {
  let next = 0;
  return new PdfWorkerHost(
    new PdfLibReader(undefined, () => `s${String((next += 1))}`),
    new PdfLibWriter(),
    new ZipBundle(),
  );
}

async function blobOf(pageCount: number): Promise<Blob> {
  return new Blob([await makePdf(pageCount)]);
}

function bytesOf(response: PdfResponse): Uint8Array {
  if (!response.ok || !('bytes' in response)) {
    throw new Error(`Expected bytes, got ${JSON.stringify(response)}`);
  }
  return response.bytes;
}

describe('PdfWorkerHost', () => {
  it('opens a file and answers with its id and page count only', async () => {
    const { response } = await newHost().handle({
      id: 1,
      type: 'open',
      name: 'a.pdf',
      file: await blobOf(3),
    });

    expect(response).toEqual({ id: 1, ok: true, source: { sourceId: 's1', pageCount: 3 } });
  });

  it('builds a PDF from opened sources and transfers the result', async () => {
    const host = newHost();
    await host.handle({ id: 1, type: 'open', name: 'a.pdf', file: await blobOf(2) });

    const { response, transfer } = await host.handle({
      id: 2,
      type: 'build',
      pages: PageSequence.fromSource('s1', 2).reverse().toData(),
    });

    const document = await PDFDocument.load(bytesOf(response));
    expect(document.getPageCount()).toBe(2);
    expect(transfer).toHaveLength(1);
  });

  it('splits into a ZIP holding one PDF per part', async () => {
    const host = newHost();
    await host.handle({ id: 1, type: 'open', name: 'a.pdf', file: await blobOf(3) });
    const pages = PageSequence.fromSource('s1', 3);

    const { response } = await host.handle({
      id: 2,
      type: 'split',
      parts: [
        { name: 'a-p1.pdf', pages: pages.keep(PageSelection.of([0])).toData() },
        { name: 'a-p2-3.pdf', pages: pages.toData().slice(1) },
      ],
    });

    expect(Object.keys(unzipSync(bytesOf(response)))).toEqual(['a-p1.pdf', 'a-p2-3.pdf']);
  });

  it('reports engine errors by code and file name, never with file content', async () => {
    const { response } = await newHost().handle({
      id: 7,
      type: 'open',
      name: 'photo.pdf',
      file: new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])]),
    });

    expect(response).toEqual({ id: 7, ok: false, code: 'not-a-pdf', fileName: 'photo.pdf' });
  });

  it('forgets a source, which can then no longer be used', async () => {
    const host = newHost();
    await host.handle({ id: 1, type: 'open', name: 'a.pdf', file: await blobOf(1) });

    await host.handle({ id: 2, type: 'forget', sourceId: 's1' });
    const { response } = await host.handle({
      id: 3,
      type: 'build',
      pages: PageSequence.fromSource('s1', 1).toData(),
    });

    expect(response).toEqual({ id: 3, ok: false, code: 'write-failed' });
  });

  it('maps unexpected failures to a generic code', async () => {
    const failing = new PdfWorkerHost(
      { read: () => Promise.reject(new Error('out of memory')) },
      new PdfLibWriter(),
      new ZipBundle(),
    );

    const { response } = await failing.handle({
      id: 1,
      type: 'open',
      name: 'a.pdf',
      file: await blobOf(1),
    });

    expect(response).toEqual({ id: 1, ok: false, code: 'unreadable', fileName: 'a.pdf' });
  });
});
