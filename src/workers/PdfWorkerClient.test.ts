// @vitest-environment node
import { PDFDocument } from '@cantoo/pdf-lib';

import { ZipBundle } from '../engines/archive/ZipBundle';
import { PageSequence } from '../engines/pdf/PageSequence';
import { PdfError } from '../engines/pdf/PdfError';
import { PdfLibReader } from '../engines/pdf/PdfLibReader';
import { PdfLibWriter } from '../engines/pdf/PdfLibWriter';
import { makePdf } from '../engines/pdf/testing';
import type { PdfRequest, PdfResponse } from './pdfProtocol';
import { PdfWorkerClient, type WorkerPort } from './PdfWorkerClient';
import { PdfWorkerHost } from './PdfWorkerHost';

/** Stands in for a real Worker: same message flow, same thread. */
class InProcessPort implements WorkerPort {
  readonly sent: PdfRequest[] = [];
  terminated = false;
  private listener: ((event: MessageEvent<PdfResponse>) => void) | undefined;
  private readonly host = new PdfWorkerHost(
    new PdfLibReader(),
    new PdfLibWriter(),
    new ZipBundle(),
  );

  postMessage(request: PdfRequest): void {
    this.sent.push(request);
    void this.host.handle(request).then(({ response }) => {
      this.listener?.({ data: response } as MessageEvent<PdfResponse>);
    });
  }

  addEventListener(_type: 'message', listener: (event: MessageEvent<PdfResponse>) => void): void {
    this.listener = listener;
  }

  terminate(): void {
    this.terminated = true;
  }
}

describe('PdfWorkerClient', () => {
  it('opens files and builds a PDF through the worker', async () => {
    const client = new PdfWorkerClient(() => new InProcessPort());
    const source = await client.open(new Blob([await makePdf(2)]), 'a.pdf');

    const bytes = await client.build(PageSequence.fromSource(source.sourceId, source.pageCount));

    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  });

  it('splits through the worker', async () => {
    const client = new PdfWorkerClient(() => new InProcessPort());
    const { sourceId } = await client.open(new Blob([await makePdf(2)]), 'a.pdf');
    const sequence = PageSequence.fromSource(sourceId, 2);

    const zip = await client.split([
      { name: 'one.pdf', sequence },
      { name: 'two.pdf', sequence },
    ]);

    expect(zip.length).toBeGreaterThan(0);
  });

  it('turns an error answer back into a PdfError', async () => {
    const client = new PdfWorkerClient(() => new InProcessPort());

    const error = await client.open(new Blob(['hello']), 'note.pdf').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PdfError);
    expect((error as PdfError).code).toBe('not-a-pdf');
    expect((error as PdfError).fileName).toBe('note.pdf');
  });

  it('answers each request with its own response, even out of order', async () => {
    const client = new PdfWorkerClient(() => new InProcessPort());

    const [big, small] = await Promise.all([
      client.open(new Blob([await makePdf(40)]), 'big.pdf'),
      client.open(new Blob([await makePdf(1)]), 'small.pdf'),
    ]);

    expect(big.pageCount).toBe(40);
    expect(small.pageCount).toBe(1);
  });

  it('tells the worker to forget a source', () => {
    const port = new InProcessPort();

    new PdfWorkerClient(() => port).forget('abc');

    expect(port.sent[0]).toMatchObject({ type: 'forget', sourceId: 'abc' });
  });

  it('ignores answers to unknown requests', () => {
    const port = new InProcessPort();
    new PdfWorkerClient(() => port).forget('x');

    expect(() => {
      (port as unknown as { listener: (e: { data: PdfResponse }) => void }).listener({
        data: { id: 999, ok: true },
      });
    }).not.toThrow();
  });

  it('stops the worker when disposed and fails what was pending', async () => {
    const port = new InProcessPort();
    const client = new PdfWorkerClient(() => port);
    const pending = client.open(new Blob([await makePdf(1)]), 'a.pdf');

    client.dispose();

    expect(port.terminated).toBe(true);
    await expect(pending).rejects.toBeInstanceOf(PdfError);
  });

  it('starts a new worker after being disposed', async () => {
    const ports: InProcessPort[] = [];
    const client = new PdfWorkerClient(() => {
      const port = new InProcessPort();
      ports.push(port);
      return port;
    });
    client.dispose();

    await client.open(new Blob([await makePdf(1)]), 'a.pdf');

    expect(ports).toHaveLength(1);
  });
});
