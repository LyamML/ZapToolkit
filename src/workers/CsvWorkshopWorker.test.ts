import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_READ_SETTINGS } from '../engines/csv/CsvWorkshop';
import type { CsvRequest, CsvWorkerMessage } from './csvWorkshopProtocol';
import {
  CsvWorkerError,
  CsvWorkshopWorkerClient,
  type CsvWorkerPort,
} from './CsvWorkshopWorkerClient';
import { CsvWorkshopWorkerHost, transferOf } from './CsvWorkshopWorkerHost';

const OPEN: CsvRequest = {
  id: 1,
  type: 'open',
  source: { kind: 'text', text: 'a,b\n1,2\n3,4\n' },
  settings: DEFAULT_READ_SETTINGS,
};

describe('CsvWorkshopWorkerHost', () => {
  it('keeps the table between requests', () => {
    const host = new CsvWorkshopWorkerHost();
    expect(host.handle(OPEN)).toMatchObject({ ok: true, result: { rows: 2, columns: 2 } });
    expect(host.handle({ id: 2, type: 'view', query: { filters: [], search: '3' } })).toMatchObject(
      { ok: true, result: { count: 1 } },
    );
    expect(
      host.handle({ id: 3, type: 'window', from: 0, count: 10, columnFrom: 0, columnTo: 2 }),
    ).toMatchObject({ ok: true, result: { rows: [{ row: 1, cells: ['3', '4'] }] } });
    expect(host.handle({ id: 4, type: 'cell', row: 0, column: 1 })).toMatchObject({ result: '2' });
    expect(host.handle({ id: 5, type: 'locate', row: 1 })).toMatchObject({ result: 0 });
    expect(host.handle({ id: 6, type: 'guarded', viewOnly: false })).toMatchObject({ result: 0 });
    expect(
      host.handle({
        id: 7,
        type: 'save',
        request: { target: 'as-received', guard: true, viewOnly: true },
      }),
    ).toMatchObject({ result: { text: 'a,b\n3,4\n' } });
    expect(
      host.handle({ id: 8, type: 'reread', settings: { ...DEFAULT_READ_SETTINGS, header: false } }),
    ).toMatchObject({ result: { rows: 3 } });
    expect(host.handle({ id: 9, type: 'close' })).toEqual({ id: 9, ok: true, result: null });
    expect(host.handle({ id: 10, type: 'locate', row: 0 })).toEqual({
      id: 10,
      ok: false,
      failure: { code: 'no-table', details: {} },
    });
  });

  it('names the bytes of a saved file, to move them to the page without a copy', () => {
    const host = new CsvWorkshopWorkerHost();
    host.handle(OPEN);
    const response = host.handle({
      id: 2,
      type: 'save-file',
      request: { target: 'as-received', guard: false, viewOnly: false },
    });
    if (!response.ok) throw new Error('no file');
    const { bytes } = response.result as { bytes: Uint8Array };
    expect(new TextDecoder().decode(bytes)).toBe('a,b\n1,2\n3,4\n');
    expect(transferOf(response)).toEqual([bytes.buffer]);
    expect(transferOf(host.handle({ id: 3, type: 'cell', row: 0, column: 0 }))).toEqual([]);
  });

  it('gives the code of a refusal, never the content of the file', () => {
    const host = new CsvWorkshopWorkerHost();
    const response = host.handle({ ...OPEN, source: { kind: 'text', text: '  ' } });
    expect(response).toEqual({ id: 1, ok: false, failure: { code: 'empty', details: {} } });
  });

  it('turns an unexpected error into a worker failure', () => {
    const host = new CsvWorkshopWorkerHost({
      cellValue: () => {
        throw new TypeError('secret cell');
      },
    } as never);
    expect(host.handle({ id: 1, type: 'cell', row: 0, column: 0 })).toEqual({
      id: 1,
      ok: false,
      failure: { code: 'worker-failed' },
    });
  });
});

class FakePort implements CsvWorkerPort {
  readonly sent: CsvRequest[] = [];
  readonly transfers: (readonly Transferable[] | undefined)[] = [];
  terminated = false;
  private onMessage: ((event: MessageEvent<CsvWorkerMessage>) => void) | undefined;

  constructor(private readonly host = new CsvWorkshopWorkerHost()) {}

  postMessage(message: unknown, transfer?: Transferable[]): void {
    const request = message as CsvRequest;
    this.sent.push(request);
    this.transfers.push(transfer);
    queueMicrotask(() => {
      const response = this.host.handle(request, (progress) => {
        this.onMessage?.({ data: { id: request.id, kind: 'progress', progress } } as never);
      });
      this.onMessage?.({ data: response } as MessageEvent<CsvWorkerMessage>);
    });
  }

  addEventListener(
    type: 'message' | 'error',
    listener: (event: MessageEvent<CsvWorkerMessage>) => void,
  ): void {
    if (type === 'message') this.onMessage = listener;
  }

  terminate(): void {
    this.terminated = true;
  }
}

describe('CsvWorkshopWorkerClient', () => {
  it('answers requests and sends the progress of an opening to its listener', async () => {
    const port = new FakePort();
    const client = new CsvWorkshopWorkerClient(() => port);
    const progress = vi.fn();
    client.onProgress(progress);
    const rows = 'a\n'.repeat(40_000);
    const summary = await client.request({
      type: 'open',
      source: { kind: 'text', text: `x\n${rows}` },
      settings: DEFAULT_READ_SETTINGS,
    });
    expect(summary.rows).toBe(40_000);
    expect(progress).toHaveBeenCalled();
    client.onProgress(undefined);
  });

  it('moves the bytes of a file to the worker instead of copying them', async () => {
    const port = new FakePort();
    const client = new CsvWorkshopWorkerClient(() => port);
    const bytes = new TextEncoder().encode('a\n1\n');
    await client.request({
      type: 'open',
      source: { kind: 'bytes', bytes, name: 'a.csv' },
      settings: DEFAULT_READ_SETTINGS,
    });
    expect(port.transfers[0]).toEqual([bytes.buffer]);
    await client.request({ type: 'locate', row: 0 });
    expect(port.transfers[1]).toEqual([]);
  });

  it('rejects with the failure of the engine', async () => {
    const client = new CsvWorkshopWorkerClient(() => new FakePort());
    await expect(client.request({ type: 'locate', row: 0 })).rejects.toBeInstanceOf(CsvWorkerError);
  });

  it('never stops the worker for time: it keeps the file', async () => {
    vi.useFakeTimers();
    try {
      const port = new FakePort();
      const client = new CsvWorkshopWorkerClient(() => port);
      const opening = client.request({
        type: 'open',
        source: { kind: 'text', text: 'a\n1\n' },
        settings: DEFAULT_READ_SETTINGS,
      });
      await vi.advanceTimersByTimeAsync(60_000);
      await expect(opening).resolves.toMatchObject({ rows: 1 });
      expect(port.terminated).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts a real worker in the browser', () => {
    const started: unknown[] = [];
    vi.stubGlobal(
      'Worker',
      class {
        constructor(url: URL) {
          started.push(url);
        }
        postMessage(): void {
          // Nothing: the request stays pending.
        }
        addEventListener(): void {
          // Nothing to listen to.
        }
        terminate(): void {
          // Nothing to stop.
        }
      },
    );
    try {
      const client = CsvWorkshopWorkerClient.forBrowser();
      void client.request({ type: 'close' }).catch(() => undefined);
      expect(started).toHaveLength(1);
      client.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
