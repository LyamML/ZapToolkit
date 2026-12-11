import { afterEach, describe, expect, it, vi } from 'vitest';

import { DataConverter, READER_LOADERS } from '../engines/data/DataConverter';
import { DATA_LIMITS } from '../engines/data/DataLimits';
import { defaultTarget } from '../engines/data/DataOptions';
import type { DataFailure, DataRequest, DataRequestBody, DataWorkerMessage } from './dataProtocol';
import {
  DATA_TIME_LIMITS,
  DataWorkerClient,
  DataWorkerError,
  type DataWorkerPort,
} from './DataWorkerClient';
import { DataWorkerHost } from './DataWorkerHost';

type ConvertBody = Extract<DataRequestBody, { readonly type: 'convert' }>;

function body(text: string, to: 'json' | 'yaml' = 'yaml'): ConvertBody {
  return {
    type: 'convert',
    text,
    from: 'auto',
    to: to === 'json' ? defaultTarget('json') : defaultTarget('yaml'),
  };
}

async function failureOfHost(
  request: DataRequest,
  host = new DataWorkerHost(),
): Promise<DataFailure> {
  const response = await host.handle(request);
  if (response.ok) throw new Error('Expected a failure');
  return response.failure;
}

describe('DataWorkerHost', () => {
  it('answers with the conversion', async () => {
    expect(await new DataWorkerHost().handle({ ...body('a: 1\n', 'json'), id: 4 })).toEqual({
      id: 4,
      ok: true,
      result: {
        text: '{\n  "a": 1\n}\n',
        from: 'yaml',
        detected: true,
        losses: [],
        stats: { documents: 1, depth: 1 },
        output: {},
      },
    });
  });

  it('decodes the bytes of a file', async () => {
    const response = await new DataWorkerHost().handle({
      type: 'decode',
      bytes: new Uint8Array([0x63, 0x61, 0x66, 0xe9]),
      encoding: 'auto',
      id: 2,
    });
    expect(response).toEqual({
      id: 2,
      ok: true,
      result: { text: 'café', encoding: 'windows-1252', fellBack: true },
    });
  });

  it('says it started only once the reader is loaded', async () => {
    const events: string[] = [];
    const host = new DataWorkerHost(
      new DataConverter(DATA_LIMITS, {
        ...READER_LOADERS,
        toml: async (limits) => {
          events.push('loading');
          const reader = await READER_LOADERS.toml(limits);
          events.push('loaded');
          return reader;
        },
      }),
    );
    const response = await host.handle({ ...body('a = 1\n'), id: 1 }, () => events.push('started'));
    expect(response.ok).toBe(true);
    expect(events).toEqual(['loading', 'loaded', 'started']);
  });

  it('turns each error into a failure code and its details', async () => {
    expect(await failureOfHost({ ...body('{"a":\n1,}'), id: 1 })).toEqual({
      code: 'invalid-source',
      details: {
        reason: 'json',
        position: { line: 2, column: 3 },
        jsonIssue: expect.any(Object) as object,
      },
    });
    expect(await failureOfHost({ ...body('words only'), id: 1 })).toEqual({
      code: 'unknown-format',
      details: {},
    });
    expect(
      await failureOfHost({
        type: 'decode',
        bytes: new Uint8Array([0x61, 0]),
        encoding: 'auto',
        id: 1,
      }),
    ).toEqual({ code: 'not-text', details: {} });
  });

  it('never sends a stack trace back', async () => {
    const convert = vi.spyOn(DataConverter.prototype, 'convert').mockImplementation(() => {
      throw new Error('secret');
    });
    expect(await failureOfHost({ ...body('{}'), id: 1 })).toEqual({ code: 'worker-failed' });
    convert.mockRestore();
  });
});

/** Stands in for a real Worker: same message flow, same thread. */
class InProcessPort implements DataWorkerPort {
  terminated = false;
  silent = false;
  private message: ((event: MessageEvent<DataWorkerMessage>) => void) | undefined;

  constructor(private readonly host: DataWorkerHost) {}

  postMessage(request: DataRequest): void {
    this.send({ id: request.id, kind: 'started' });
    if (!this.silent) {
      void this.host.handle(request).then((response) => {
        this.send(response);
      });
    }
  }

  addEventListener(
    type: 'message' | 'error',
    listener: (event: MessageEvent<DataWorkerMessage>) => void,
  ): void {
    if (type === 'message') this.message = listener;
  }

  terminate(): void {
    this.terminated = true;
  }

  private send(message: DataWorkerMessage): void {
    if (!this.terminated) {
      this.message?.({ data: message } as MessageEvent<DataWorkerMessage>);
    }
  }
}

describe('DataWorkerClient', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function failureOf(promise: Promise<unknown>): Promise<DataFailure> {
    try {
      await promise;
    } catch (error) {
      if (error instanceof DataWorkerError) return error.failure;
      throw error;
    }
    throw new Error('Expected a failure');
  }

  it('gives the result of a conversion and rejects with a failure', async () => {
    const client = new DataWorkerClient(() => new InProcessPort(new DataWorkerHost()));
    expect((await client.request(body('{"a": 1}'))).from).toBe('json');
    expect(await failureOf(client.request(body('')))).toEqual({ code: 'empty', details: {} });
  });

  it('stops a conversion past 10 s and goes on in a fresh worker (E10)', async () => {
    expect(DATA_TIME_LIMITS).toEqual({ convert: 10_000, decode: 10_000 });
    vi.useFakeTimers();
    const ports: InProcessPort[] = [];
    const client = new DataWorkerClient(() => {
      const port = new InProcessPort(new DataWorkerHost());
      port.silent = ports.length === 0;
      ports.push(port);
      return port;
    });
    const failure = failureOf(client.request(body('{"a": 1}')));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await failure).toEqual({ code: 'timeout', kind: 'convert' });
    expect(ports[0]?.terminated).toBe(true);
    vi.useRealTimers();
    expect((await client.request(body('{"b": 1}'))).text).toBe('b: 1\n');
    expect(ports).toHaveLength(2);
  });

  it('makes a client of the real worker', () => {
    const created: unknown[] = [];
    vi.stubGlobal(
      'Worker',
      class {
        readonly url: URL;
        constructor(url: URL) {
          this.url = url;
          created.push(url);
        }
      },
    );
    expect(DataWorkerClient.forBrowser()).toBeInstanceOf(DataWorkerClient);
    vi.unstubAllGlobals();
  });
});
