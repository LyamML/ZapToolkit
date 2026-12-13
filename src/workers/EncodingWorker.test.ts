import { afterEach, describe, expect, it, vi } from 'vitest';

import { EncodingEngine } from '../engines/encoding/EncodingEngine';
import { DEFAULT_OPTIONS, ENCODING_LIMITS } from '../engines/encoding/EncodingTypes';
import type {
  EncodingFailure,
  EncodingRequest,
  EncodingRequestBody,
  EncodingWorkerMessage,
} from './encodingProtocol';
import {
  ENCODING_TIME_LIMITS,
  EncodingWorkerClient,
  EncodingWorkerError,
  type EncodingWorkerPort,
} from './EncodingWorkerClient';
import { EncodingWorkerHost, transferablesOf } from './EncodingWorkerHost';

function body(text: string, codec: 'base64' | 'html' = 'base64'): EncodingRequestBody {
  return {
    type: 'run',
    codec,
    direction: 'decode',
    input: { kind: 'text', text },
    options: DEFAULT_OPTIONS[codec],
    target: 'text',
  };
}

describe('EncodingWorkerHost', () => {
  it('answers with the result, a fault of the input included', async () => {
    const host = new EncodingWorkerHost();
    expect(await host.handle({ ...body('Zg=='), id: 3 })).toMatchObject({
      id: 3,
      ok: true,
      result: { kind: 'text', text: 'f' },
    });
    expect(await host.handle({ ...body('Z$'), id: 4 })).toMatchObject({
      ok: true,
      result: { kind: 'fault', fault: { code: 'invalid-char', char: '$' } },
    });
  });

  it('says it started before loading the HTML entities: the time limit covers the load', async () => {
    const events: string[] = [];
    const host = new EncodingWorkerHost(
      new EncodingEngine(ENCODING_LIMITS, async () => {
        events.push('loading');
        await Promise.resolve();
        events.push('loaded');
        return (html) => html.replace('&amp;', '&');
      }),
    );
    const response = await host.handle({ ...body('a &amp; b', 'html'), id: 1 }, () =>
      events.push('started'),
    );
    expect(response).toMatchObject({ ok: true, result: { text: 'a & b' } });
    expect(events).toEqual(['started', 'loading', 'loaded']);
  });

  it('never sends a stack trace or the input back', async () => {
    const run = vi.spyOn(EncodingEngine.prototype, 'run').mockImplementation(() => {
      throw new Error('secret token');
    });
    expect(await new EncodingWorkerHost().handle({ ...body('Zg=='), id: 1 })).toEqual({
      id: 1,
      ok: false,
      failure: { code: 'worker-failed' },
    });
    run.mockRestore();
  });

  it('moves the bytes of a decoded file, and nothing else', async () => {
    const host = new EncodingWorkerHost();
    const file = await host.handle({ ...body('iVBORw0KGgo='), target: 'file', id: 1 });
    expect(transferablesOf(file)).toHaveLength(1);
    expect(transferablesOf(await host.handle({ ...body('Zg=='), id: 2 }))).toEqual([]);
    expect(transferablesOf({ id: 3, ok: false, failure: { code: 'superseded' } })).toEqual([]);
  });
});

/** Stands in for a real Worker: same message flow, same thread. */
class InProcessPort implements EncodingWorkerPort {
  terminated = false;
  silent = false;
  private message: ((event: MessageEvent<EncodingWorkerMessage>) => void) | undefined;

  constructor(private readonly host: EncodingWorkerHost) {}

  postMessage(request: EncodingRequest): void {
    this.send({ id: request.id, kind: 'started' });
    if (!this.silent) {
      void this.host.handle(request).then((response) => {
        this.send(response);
      });
    }
  }

  addEventListener(
    type: 'message' | 'error',
    listener: (event: MessageEvent<EncodingWorkerMessage>) => void,
  ): void {
    if (type === 'message') this.message = listener;
  }

  terminate(): void {
    this.terminated = true;
  }

  private send(message: EncodingWorkerMessage): void {
    if (!this.terminated) {
      this.message?.({ data: message } as MessageEvent<EncodingWorkerMessage>);
    }
  }
}

async function failureOf(promise: Promise<unknown>): Promise<EncodingFailure> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof EncodingWorkerError) return error.failure;
    throw error;
  }
  throw new Error('Expected a failure');
}

describe('EncodingWorkerClient', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('gives the result of a request', async () => {
    const client = new EncodingWorkerClient(() => new InProcessPort(new EncodingWorkerHost()));
    expect(await client.request(body('Zg=='))).toMatchObject({ text: 'f' });
  });

  it('drops the older requests when a newer one comes: the latest wins', async () => {
    const client = new EncodingWorkerClient(() => new InProcessPort(new EncodingWorkerHost()));
    const first = failureOf(client.request(body('Zg==')));
    const second = failureOf(client.request(body('Zm8=')));
    const third = client.request(body('Zm9v'));
    expect(await first).toEqual({ code: 'superseded' });
    expect(await second).toEqual({ code: 'superseded' });
    expect(await third).toMatchObject({ text: 'foo' });
  });

  it('stops a computation past 5 s and goes on in a fresh worker (E9)', async () => {
    expect(ENCODING_TIME_LIMITS).toEqual({ run: 5_000 });
    vi.useFakeTimers();
    const ports: InProcessPort[] = [];
    const client = new EncodingWorkerClient(() => {
      const port = new InProcessPort(new EncodingWorkerHost());
      port.silent = ports.length === 0;
      ports.push(port);
      return port;
    });
    const failure = failureOf(client.request(body('Zg==')));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await failure).toEqual({ code: 'timeout', kind: 'run' });
    expect(ports[0]?.terminated).toBe(true);
    vi.useRealTimers();
    expect(await client.request(body('Zm8='))).toMatchObject({ text: 'fo' });
    expect(ports).toHaveLength(2);
  });

  it('makes a client of the real worker, as a module', () => {
    const created: { url: URL; options: unknown }[] = [];
    vi.stubGlobal(
      'Worker',
      class {
        constructor(url: URL, options: unknown) {
          created.push({ url, options });
        }
        addEventListener(): void {
          // Not needed here.
        }
        postMessage(): void {
          // Not needed here.
        }
        terminate(): void {
          // Not needed here.
        }
      },
    );
    const client = EncodingWorkerClient.forBrowser();
    void client.request(body('Zg==')).catch(() => undefined);
    expect(created[0]?.url.href).toContain('encoding.worker');
    expect(created[0]?.options).toEqual({ type: 'module' });
    client.dispose();
  });
});
