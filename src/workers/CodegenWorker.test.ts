import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  CODEGEN_LIMITS,
  defaultOptions,
  READ_DEFAULTS,
  TypeConverter,
} from '../engines/codegen/TypeConverter';
import type {
  CodegenFailure,
  CodegenRequest,
  CodegenRequestBody,
  CodegenWorkerMessage,
} from './codegenProtocol';
import {
  CodegenWorkerClient,
  CodegenWorkerError,
  type CodegenWorkerPort,
} from './CodegenWorkerClient';
import { CodegenWorkerHost } from './CodegenWorkerHost';

function body(text: string): CodegenRequestBody {
  return {
    type: 'convert',
    target: 'go',
    options: defaultOptions('go'),
    text,
    rootName: 'Root',
    read: READ_DEFAULTS,
  };
}

function failureOfHost(text: string, maxOutputBytes?: number): CodegenFailure {
  const host =
    maxOutputBytes === undefined
      ? new CodegenWorkerHost()
      : new CodegenWorkerHost(new TypeConverter({ ...CODEGEN_LIMITS, maxOutputBytes }));
  const response = host.handle({ ...body(text), id: 1 });
  if (response.ok) throw new Error('Expected a failure');
  return response.failure;
}

describe('CodegenWorkerHost', () => {
  it('answers with the files and the number of types', () => {
    expect(new CodegenWorkerHost().handle({ ...body('{"a": {"b": 1}}'), id: 7 })).toEqual({
      id: 7,
      ok: true,
      result: {
        files: [
          {
            name: 'root.go',
            content:
              'package main\n\ntype Root struct {\n\tA A `json:"a"`\n}\n\ntype A struct {\n\tB int `json:"b"`\n}\n',
          },
        ],
        types: 2,
      },
    });
  });

  it('turns each error into a failure code', () => {
    expect(failureOfHost('')).toEqual({ code: 'empty' });
    expect(failureOfHost('{')).toMatchObject({ code: 'invalid-json', issue: { line: 1 } });
    expect(failureOfHost(`"${'a'.repeat(3 * 1024 * 1024)}"`)).toMatchObject({ code: 'too-large' });
    expect(failureOfHost('['.repeat(65) + ']'.repeat(65))).toEqual({ code: 'too-deep' });
    const fields = JSON.stringify(
      Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`f${String(i)}`, i])),
    );
    expect(failureOfHost(fields)).toEqual({ code: 'too-many-fields', count: 2001 });
    expect(failureOfHost(JSON.stringify({ a: 'x'.repeat(1000) }), 10)).toEqual({
      code: 'output-too-large',
      bytes: expect.any(Number) as number,
    });
    const classes = JSON.stringify(
      Array.from({ length: 501 }, (_, i) => ({ [`k${String(i)}`]: { a: i } })),
    );
    const many = new CodegenWorkerHost().handle({
      ...body(classes),
      read: { ...READ_DEFAULTS, mergeSameShapes: false },
      id: 1,
    });
    expect(many).toMatchObject({ ok: false, failure: { code: 'too-many-classes' } });
  });

  it('never sends a stack trace back', () => {
    const convert = vi.spyOn(TypeConverter.prototype, 'convert').mockImplementation(() => {
      throw new Error('secret');
    });
    expect(failureOfHost('1')).toEqual({ code: 'worker-failed' });
    convert.mockRestore();
  });
});

/** Stands in for a real Worker: same message flow, same thread. */
class InProcessPort implements CodegenWorkerPort {
  terminated = false;
  silent = false;
  private message: ((event: MessageEvent<CodegenWorkerMessage>) => void) | undefined;

  constructor(private readonly host: CodegenWorkerHost) {}

  postMessage(request: CodegenRequest): void {
    this.send({ id: request.id, kind: 'started' });
    if (!this.silent) {
      queueMicrotask(() => {
        this.send(this.host.handle(request));
      });
    }
  }

  addEventListener(
    type: 'message' | 'error',
    listener: (event: MessageEvent<CodegenWorkerMessage>) => void,
  ): void {
    if (type === 'message') this.message = listener;
  }

  terminate(): void {
    this.terminated = true;
  }

  private send(message: CodegenWorkerMessage): void {
    if (!this.terminated) {
      this.message?.({ data: message } as MessageEvent<CodegenWorkerMessage>);
    }
  }
}

describe('CodegenWorkerClient', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function failureOf(promise: Promise<unknown>): Promise<CodegenFailure> {
    try {
      await promise;
    } catch (error) {
      if (error instanceof CodegenWorkerError) return error.failure;
      throw error;
    }
    throw new Error('Expected a failure');
  }

  it('gives the result of a conversion and rejects with a failure', async () => {
    const client = new CodegenWorkerClient(() => new InProcessPort(new CodegenWorkerHost()));
    expect((await client.request(body('{"a": 1}'))).types).toBe(1);
    expect(await failureOf(client.request(body('{')))).toMatchObject({ code: 'invalid-json' });
  });

  it('stops a conversion past its time limit and goes on in a fresh worker', async () => {
    vi.useFakeTimers();
    const ports: InProcessPort[] = [];
    const client = new CodegenWorkerClient(() => {
      const port = new InProcessPort(new CodegenWorkerHost());
      port.silent = ports.length === 0;
      ports.push(port);
      return port;
    });
    const stuck = client.request(body('{"a": 1}'));
    const failure = failureOf(stuck);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await failure).toEqual({ code: 'timeout', kind: 'convert' });
    expect(ports[0]?.terminated).toBe(true);
    vi.useRealTimers();
    expect((await client.request(body('{"b": 1}'))).types).toBe(1);
    expect(ports).toHaveLength(2);
  });
});
