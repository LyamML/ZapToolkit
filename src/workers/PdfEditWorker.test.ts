import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { zlibSync } from 'fflate';

import { quotePdf } from '../engines/pdf/edit/fixtures';
import { liberation, testFontSource } from '../engines/pdf/fonts/testing';
import type { ZapFamily } from '../engines/pdf/fonts/FontChooser';
import type { PdfEditRequestBody, PdfEditResponse, PdfEditWorkerMessage } from './pdfEditProtocol';
import {
  PdfEditWorkerClient,
  PdfEditWorkerError,
  type PdfEditWorkerPort,
} from './PdfEditWorkerClient';
import { PdfEditWorkerHost } from './PdfEditWorkerHost';

const fonts = testFontSource();

function buffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer;
}

let nextId = 1;
function ask(host: PdfEditWorkerHost, body: PdfEditRequestBody): Promise<PdfEditResponse> {
  nextId += 1;
  return host.handle({ ...body, id: nextId });
}

describe('PdfEditWorkerHost', () => {
  it('opens a document, then answers about it', async () => {
    const host = new PdfEditWorkerHost(fonts);
    const opened = await ask(host, {
      type: 'open',
      name: 'quote.pdf',
      bytes: buffer(await quotePdf()),
    });
    expect(opened).toMatchObject({ ok: true, result: { pageCount: 2 } });
    const words = await ask(host, { type: 'words', page: 0 });
    expect(words.ok && 'words' in words.result && words.result.words.length).toBeGreaterThan(3);
    const found = await ask(host, { type: 'search', query: 'lyon' });
    expect(found.ok && Array.isArray(found.result) && found.result.length).toBe(3);
  });

  it('checks a text against the document fonts, then Liberation Sans', async () => {
    const host = new PdfEditWorkerHost(fonts);
    await ask(host, { type: 'open', name: 'quote.pdf', bytes: buffer(await quotePdf()) });
    const sans = { kind: 'zap', family: 'sans', bold: false, italic: false } as const;
    expect(await ask(host, { type: 'check', font: sans, text: 'Привет мир' })).toMatchObject({
      ok: true,
      result: { kind: 'zap', family: 'sans' },
    });
    expect(await ask(host, { type: 'check', font: sans, text: '東' })).toMatchObject({
      ok: true,
      result: { kind: 'impossible', missing: ['東'] },
    });
    const serif = { kind: 'zap', family: 'serif', bold: false, italic: false } as const;
    expect(await ask(host, { type: 'check', font: serif, text: 'Été' })).toMatchObject({
      result: { kind: 'zap', family: 'serif' },
    });
  });

  it('says when Liberation Sans cannot be loaded (E11), and tries again next time', async () => {
    let calls = 0;
    const flaky = {
      load: (family: ZapFamily, bold: boolean, italic: boolean) => {
        calls += 1;
        return calls === 1
          ? Promise.reject(new Error('offline'))
          : Promise.resolve(liberation(family, bold, italic));
      },
    };
    const host = new PdfEditWorkerHost(flaky);
    await ask(host, { type: 'open', name: 'quote.pdf', bytes: buffer(await quotePdf()) });
    const sans = { kind: 'zap', family: 'sans', bold: false, italic: false } as const;
    expect(await ask(host, { type: 'check', font: sans, text: 'Ж' })).toMatchObject({
      ok: false,
      failure: { code: 'font-unavailable' },
    });
    expect(await ask(host, { type: 'check', font: sans, text: 'Ж' })).toMatchObject({ ok: true });
  });

  it('saves the edited file', async () => {
    const host = new PdfEditWorkerHost(fonts, undefined, () => new Date('2026-12-06'));
    await ask(host, { type: 'open', name: 'quote.pdf', bytes: buffer(await quotePdf()) });
    const plan = {
      edits: [
        {
          kind: 'whiteout' as const,
          id: 'w',
          page: 0,
          rect: { x0: 0, y0: 0, x1: 10, y1: 10 },
          colour: [1, 1, 1] as const,
        },
      ],
      fields: {},
      flatten: false,
    };
    const saved = await ask(host, { type: 'save', plan });
    expect(saved.ok).toBe(true);
    if (saved.ok && 'bytes' in saved.result) {
      expect((await PDFDocument.load(saved.result.bytes)).getPageCount()).toBe(2);
      expect(saved.result.remnants).toEqual([]);
    }
  });

  it('says a page is too complex when its content inflates past the limit', async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([200, 200]);
    const packed = Uint8Array.from(zlibSync(new Uint8Array(70 * 1024 * 1024).fill(0x20)));
    page.node.set(
      PDFName.of('Contents'),
      source.context.register(
        source.context.stream(packed, { Filter: 'FlateDecode', Length: packed.length }),
      ),
    );
    const host = new PdfEditWorkerHost(fonts);
    await ask(host, { type: 'open', name: 'bomb.pdf', bytes: buffer(await source.save()) });
    expect(await ask(host, { type: 'words', page: 0 })).toMatchObject({
      ok: false,
      failure: { code: 'too-complex' },
    });
  }, 30_000);

  it('turns errors into codes', async () => {
    const host = new PdfEditWorkerHost(fonts);
    expect(await ask(host, { type: 'words', page: 0 })).toMatchObject({
      ok: false,
      failure: { code: 'no-document' },
    });
    expect(
      await ask(host, { type: 'open', name: 'a.txt', bytes: new ArrayBuffer(4) }),
    ).toMatchObject({
      ok: false,
      failure: { code: 'not-a-pdf', fileName: 'a.txt' },
    });
    await ask(host, { type: 'open', name: 'quote.pdf', bytes: buffer(await quotePdf()) });
    expect(await ask(host, { type: 'words', page: 99 })).toMatchObject({
      ok: false,
      failure: { code: 'worker-failed' },
    });
    const plan = {
      edits: [
        {
          kind: 'text' as const,
          id: 't',
          page: 0,
          origin: { x: 10, y: 10 },
          text: '東',
          style: {
            font: { kind: 'zap' as const, family: 'sans' as const, bold: false, italic: false },
            size: 10,
            colour: [0, 0, 0] as const,
          },
        },
      ],
      fields: {},
      flatten: false,
    };
    expect(await ask(host, { type: 'save', plan })).toMatchObject({
      ok: false,
      failure: { code: 'unsupported-character', character: '東' },
    });
  });
});

describe('PdfEditWorkerClient', () => {
  it('turns a failure into an error the page can read', async () => {
    let listener: ((event: MessageEvent<PdfEditWorkerMessage>) => void) | undefined;
    const port: PdfEditWorkerPort = {
      postMessage: (message) => {
        const { id } = message as { id: number };
        queueMicrotask(() => {
          listener?.({
            data: { id, ok: false, failure: { code: 'no-document' } },
          } as MessageEvent<PdfEditWorkerMessage>);
        });
      },
      addEventListener: (
        type: string,
        handler: (event: MessageEvent<PdfEditWorkerMessage>) => void,
      ) => {
        if (type === 'message') {
          listener = handler;
        }
      },
      terminate: () => undefined,
    };
    const client = new PdfEditWorkerClient(() => port);
    const failure = client.request({ type: 'words', page: 0 });
    await expect(failure).rejects.toBeInstanceOf(PdfEditWorkerError);
    await expect(failure).rejects.toMatchObject({ failure: { code: 'no-document' } });
    client.dispose();
  });
});
