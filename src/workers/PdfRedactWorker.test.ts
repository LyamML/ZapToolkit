// @vitest-environment node
import { PDFDocument } from '@cantoo/pdf-lib';

import {
  TEST_LIMITS,
  line,
  textPdf,
  whiteRasterizer,
  zapTextReader,
} from '../engines/pdf/redact/testing';
import type { PageRasterizer } from '../engines/pdf/redact/PageRaster';
import type { RedactionProgress } from '../engines/pdf/redact/RedactionWriter';
import type {
  PdfRedactRequestBody,
  PdfRedactResponse,
  PdfRedactWorkerMessage,
  RedactProgressMessage,
} from './pdfRedactProtocol';
import {
  PdfRedactWorkerClient,
  PdfRedactWorkerError,
  REDACT_TIME_LIMITS,
  type PdfRedactWorkerPort,
} from './PdfRedactWorkerClient';
import { PdfRedactWorkerHost } from './PdfRedactWorkerHost';

function buffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer;
}

/** Draws at a low resolution: the rules stay the same, the tests stay fast. */
function newHost(closed: { count: number } = { count: 0 }): PdfRedactWorkerHost {
  return new PdfRedactWorkerHost({
    openRasterizer: async (bytes) => {
      const inner: PageRasterizer = await whiteRasterizer(bytes);
      return {
        render: (page) => inner.render(page, TEST_LIMITS),
        close: () => {
          closed.count += 1;
          return Promise.resolve();
        },
      };
    },
    reader: zapTextReader,
  });
}

let nextId = 1;
function ask(
  host: PdfRedactWorkerHost,
  body: PdfRedactRequestBody,
  progress?: (progress: RedactionProgress) => void,
): Promise<PdfRedactResponse> {
  nextId += 1;
  return host.handle({ ...body, id: nextId }, progress);
}

const CONTRACT = [line('Julien Moreau, 5 impasse des Lilas'), line('Nothing to hide here')];
const ZONE = { x0: 45, y0: 295, x1: 200, y1: 315 };

describe('PdfRedactWorkerHost', () => {
  it('opens a document, then finds a text in it', async () => {
    const host = newHost();
    const opened = await ask(host, {
      type: 'open',
      name: 'contract.pdf',
      bytes: buffer(await textPdf(CONTRACT)),
    });
    expect(opened).toMatchObject({
      ok: true,
      result: { pageCount: 2, hasText: true, annotations: false, form: false, signed: false },
    });
    const found = await ask(host, { type: 'search', query: 'moreau', matchCase: false });
    expect(found.ok && Array.isArray(found.result) && found.result).toHaveLength(1);
    const exact = await ask(host, { type: 'search', query: 'moreau', matchCase: true });
    expect(exact.ok && Array.isArray(exact.result) && exact.result).toHaveLength(0);
  });

  it('says when no page has a text to search (A3)', async () => {
    const host = newHost();
    const opened = await ask(host, {
      type: 'open',
      name: 'blank.pdf',
      bytes: buffer(await textPdf([''])),
    });
    expect(opened).toMatchObject({ ok: true, result: { hasText: false } });
  });

  it('redacts, reports its progress and releases the rasterizer', async () => {
    const closed = { count: 0 };
    const host = newHost(closed);
    await ask(host, { type: 'open', name: 'c.pdf', bytes: buffer(await textPdf(CONTRACT)) });
    const steps: RedactionProgress[] = [];
    const done = await ask(
      host,
      {
        type: 'redact',
        plan: {
          zones: [{ page: 0, rect: ZONE }],
          queries: [{ text: 'Moreau', matchCase: false, keptPages: [] }],
        },
      },
      (progress) => steps.push(progress),
    );
    expect(done.ok).toBe(true);
    expect(steps.at(0)).toEqual({ phase: 'pages', done: 0, total: 1 });
    expect(steps.at(-1)).toEqual({ phase: 'verifying' });
    expect(closed.count).toBe(1);
    if (done.ok && 'pages' in done.result) {
      expect(done.result.pages.map((page) => page.page)).toEqual([0]);
      expect((await PDFDocument.load(done.result.bytes)).getPageCount()).toBe(2);
    }
  });

  it('gives no file when the plan is empty (code only)', async () => {
    const host = newHost();
    await ask(host, { type: 'open', name: 'c.pdf', bytes: buffer(await textPdf(CONTRACT)) });
    expect(await ask(host, { type: 'redact', plan: { zones: [], queries: [] } })).toMatchObject({
      ok: false,
      failure: { code: 'nothing-to-redact', problems: [] },
    });
  });

  it('fails with a code for a file that is not a PDF (E1)', async () => {
    const host = newHost();
    expect(
      await ask(host, { type: 'open', name: 'x.pdf', bytes: buffer(new Uint8Array([1, 2, 3])) }),
    ).toMatchObject({ ok: false, failure: { code: 'not-a-pdf', fileName: 'x.pdf' } });
  });

  it('refuses a request that comes before a document', async () => {
    const host = newHost();
    expect(await ask(host, { type: 'search', query: 'a', matchCase: false })).toMatchObject({
      ok: false,
      failure: { code: 'no-document' },
    });
  });

  it('reports a crash of the engine as a failure of the worker', async () => {
    const host = new PdfRedactWorkerHost({
      openRasterizer: () => Promise.reject(new Error('boom')),
    });
    await ask(host, { type: 'open', name: 'c.pdf', bytes: buffer(await textPdf(CONTRACT)) });
    expect(
      await ask(host, {
        type: 'redact',
        plan: { zones: [{ page: 0, rect: ZONE }], queries: [] },
      }),
    ).toMatchObject({ ok: false, failure: { code: 'worker-failed' } });
  });
});

/** A worker that answers when the test says so; it records what it was sent. */
class ManualPort implements PdfRedactWorkerPort {
  readonly sent: { id: number; type: string }[] = [];
  terminated = false;
  private listener: ((event: MessageEvent<PdfRedactWorkerMessage>) => void) | undefined;

  postMessage(message: { id: number; type: string }): void {
    this.sent.push(message);
  }

  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<PdfRedactWorkerMessage>) => void,
  ): void;
  addEventListener(type: 'error', listener: () => void): void;
  addEventListener(
    type: string,
    listener: (event: MessageEvent<PdfRedactWorkerMessage>) => void,
  ): void {
    if (type === 'message') {
      this.listener = listener;
    }
  }

  terminate(): void {
    this.terminated = true;
  }

  say(message: PdfRedactWorkerMessage): void {
    this.listener?.({ data: message } as MessageEvent<PdfRedactWorkerMessage>);
  }
}

function progress(id: number, step: RedactionProgress): RedactProgressMessage {
  return { id, kind: 'progress', progress: step };
}

describe('PdfRedactWorkerClient', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const plan = { zones: [{ page: 0, rect: ZONE }], queries: [] };

  it('gives each page its own 10 seconds, and hears the progress', async () => {
    const port = new ManualPort();
    const client = new PdfRedactWorkerClient(() => port);
    const steps: RedactionProgress[] = [];
    const result = client.redact(plan, (step) => steps.push(step));
    const id = port.sent[0]?.id ?? 0;
    port.say({ id, kind: 'started' });
    port.say(progress(id, { phase: 'pages', done: 0, total: 2 }));
    await vi.advanceTimersByTimeAsync(9_000);
    port.say(progress(id, { phase: 'pages', done: 1, total: 2 }));
    await vi.advanceTimersByTimeAsync(9_000);
    port.say(progress(id, { phase: 'pages', done: 2, total: 2 }));
    port.say({
      id,
      ok: true,
      result: { bytes: new ArrayBuffer(3), pages: [], scrubbed: scrubbed(), kept: [] },
    });
    expect((await result).bytes.byteLength).toBe(3);
    expect(steps.map((step) => step.phase)).toEqual(['pages', 'pages', 'pages']);
    expect(port.terminated).toBe(false);
  });

  it('stops the worker when a page takes more than 10 seconds', async () => {
    const port = new ManualPort();
    const client = new PdfRedactWorkerClient(() => port);
    const result = client.redact(plan, () => undefined);
    const failed = result.catch((error: unknown) => error);
    const id = port.sent[0]?.id ?? 0;
    port.say({ id, kind: 'started' });
    port.say(progress(id, { phase: 'pages', done: 0, total: 1 }));
    await vi.advanceTimersByTimeAsync(REDACT_TIME_LIMITS.page + 1);
    const error = await failed;
    expect(error).toBeInstanceOf(PdfRedactWorkerError);
    expect((error as PdfRedactWorkerError).failure).toEqual({ code: 'timeout', kind: 'redact' });
    expect(port.terminated).toBe(true);
  });

  it('gives the verification 60 seconds', async () => {
    const port = new ManualPort();
    const client = new PdfRedactWorkerClient(() => port);
    const failed = client.redact(plan, () => undefined).catch((error: unknown) => error);
    const id = port.sent[0]?.id ?? 0;
    port.say({ id, kind: 'started' });
    port.say(progress(id, { phase: 'verifying' }));
    await vi.advanceTimersByTimeAsync(REDACT_TIME_LIMITS.verification - 1_000);
    expect(port.terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await failed).toBeInstanceOf(PdfRedactWorkerError);
    expect(port.terminated).toBe(true);
  });

  it('never lets a pass run past 10 minutes in all', async () => {
    const port = new ManualPort();
    const client = new PdfRedactWorkerClient(() => port);
    const failed = client.redact(plan, () => undefined).catch((error: unknown) => error);
    const id = port.sent[0]?.id ?? 0;
    port.say({ id, kind: 'started' });
    // A page every 9 seconds is fast enough one by one, but the pass has its own ceiling.
    const steps = Math.floor(REDACT_TIME_LIMITS.total / 9_000);
    for (let done = 0; done <= steps; done += 1) {
      port.say(progress(id, { phase: 'pages', done, total: 1_000 }));
      await vi.advanceTimersByTimeAsync(9_000);
    }
    expect(port.terminated).toBe(true);
    expect(await failed).toBeInstanceOf(PdfRedactWorkerError);
  });
});

function scrubbed() {
  return {
    metadata: false,
    annotations: false,
    form: false,
    attachments: false,
    bookmarks: false,
    structure: false,
    scripts: false,
  };
}
