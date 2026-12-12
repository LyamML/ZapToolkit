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

async function failureOfHost(text: string, maxOutputBytes?: number): Promise<CodegenFailure> {
  const host =
    maxOutputBytes === undefined
      ? new CodegenWorkerHost()
      : new CodegenWorkerHost(new TypeConverter({ ...CODEGEN_LIMITS, maxOutputBytes }));
  const response = await host.handle({ ...body(text), id: 1 });
  if (response.ok) throw new Error('Expected a failure');
  return response.failure;
}

describe('CodegenWorkerHost', () => {
  it('answers with the files and the number of types', async () => {
    expect(await new CodegenWorkerHost().handle({ ...body('{"a": {"b": 1}}'), id: 7 })).toEqual({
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
        losses: [],
        typeNames: ['Root', 'A'],
      },
    });
  });

  it('reads Java, and gives its losses and what it read', async () => {
    const response = await new CodegenWorkerHost().handle({
      ...body('@Data class A { int a; B b; void run() {} }'),
      source: 'java',
      target: 'json-example',
      options: defaultOptions('json-example'),
      id: 3,
    });
    expect(response).toEqual({
      id: 3,
      ok: true,
      result: {
        files: [{ name: 'A.json', content: '{\n  "a": 0,\n  "b": null\n}\n' }],
        types: 1,
        losses: [
          { kind: 'annotation', name: '@Data' },
          { kind: 'method', name: 'run' },
          { kind: 'unknown-type', name: 'B' },
        ],
        counts: { class: 1, record: 0, interface: 0, type: 0, enum: 0 },
        typeNames: ['A'],
      },
    });
  });

  it('says where code cannot be read, or that it has no class', async () => {
    const java = { ...body('class {\n'), source: 'java' as const, id: 1 };
    expect(await new CodegenWorkerHost().handle(java)).toMatchObject({
      ok: false,
      failure: { code: 'invalid-source', position: { line: 1 } },
    });
    const none = { ...body('const a = 1;'), source: 'typescript' as const, id: 2 };
    expect(await new CodegenWorkerHost().handle(none)).toMatchObject({
      ok: false,
      failure: { code: 'no-declaration' },
    });
  });

  it('reads a JSON Schema, and says why one cannot be read (lot 3)', async () => {
    const host = new CodegenWorkerHost();
    const schema = (text: string, id: number) => ({
      ...body(text),
      source: 'json-schema' as const,
      id,
    });
    expect(
      await host.handle(schema('{"type": "object", "properties": {"a": {"$ref": "x.json"}}}', 1)),
    ).toMatchObject({
      ok: true,
      result: {
        losses: [{ kind: 'unfollowed-ref', name: 'x.json' }],
        counts: { class: 1 },
      },
    });
    expect(await host.handle(schema('{"type": "strng"}', 2))).toEqual({
      id: 2,
      ok: false,
      failure: { code: 'invalid-schema', name: 'strng' },
    });
    expect(await host.handle(schema('[]', 3))).toEqual({
      id: 3,
      ok: false,
      failure: { code: 'invalid-schema' },
    });
    expect(await host.handle(schema('{"type": ', 4))).toMatchObject({
      ok: false,
      failure: { code: 'invalid-json', issue: { line: 1 } },
    });
    const defs: Record<string, unknown> = {};
    for (let index = 0; index < 20; index += 1) {
      const next = { $ref: `#/$defs/d${String(index + 1)}` };
      defs[`d${String(index)}`] = { anyOf: [next, { type: 'array', items: next }] };
    }
    defs['d20'] = { type: 'string' };
    expect(
      await host.handle(schema(JSON.stringify({ $ref: '#/$defs/d0', $defs: defs }), 5)),
    ).toEqual({ id: 5, ok: false, failure: { code: 'too-complex' } });
  });

  it('says it started only once the grammar is loaded: the time limit is for the reading', async () => {
    const events: string[] = [];
    const loading = async () => {
      events.push('loading');
      await Promise.resolve();
      events.push('loaded');
      const { JavaDeclarationReader } =
        await import('../engines/codegen/read/JavaDeclarationReader');
      return new JavaDeclarationReader();
    };
    const host = new CodegenWorkerHost(
      new TypeConverter(CODEGEN_LIMITS, {
        java: loading,
        typescript: loading,
        'json-schema': loading,
      }),
    );
    const response = await host.handle(
      { ...body('class A { int a; }'), source: 'java', id: 2 },
      () => events.push('started'),
    );
    expect(response.ok).toBe(true);
    expect(events).toEqual(['loading', 'loaded', 'started']);
  });

  it('says when a reader cannot load (E9)', async () => {
    const failing = () => Promise.reject(new Error('offline'));
    const host = new CodegenWorkerHost(
      new TypeConverter(CODEGEN_LIMITS, {
        java: failing,
        typescript: failing,
        'json-schema': failing,
      }),
    );
    expect(await host.handle({ ...body('class A {}'), source: 'java', id: 1 })).toEqual({
      id: 1,
      ok: false,
      failure: { code: 'reader-unavailable' },
    });
  });

  it('turns each error into a failure code', async () => {
    expect(await failureOfHost('')).toEqual({ code: 'empty' });
    expect(await failureOfHost('{')).toMatchObject({ code: 'invalid-json', issue: { line: 1 } });
    expect(await failureOfHost(`"${'a'.repeat(3 * 1024 * 1024)}"`)).toMatchObject({
      code: 'too-large',
    });
    expect(await failureOfHost('['.repeat(65) + ']'.repeat(65))).toEqual({ code: 'too-deep' });
    const fields = JSON.stringify(
      Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`f${String(i)}`, i])),
    );
    expect(await failureOfHost(fields)).toEqual({ code: 'too-many-fields', count: 2001 });
    expect(await failureOfHost(JSON.stringify({ a: 'x'.repeat(1000) }), 10)).toEqual({
      code: 'output-too-large',
      bytes: expect.any(Number) as number,
    });
    const classes = JSON.stringify(
      Array.from({ length: 501 }, (_, i) => ({ [`k${String(i)}`]: { a: i } })),
    );
    const many = await new CodegenWorkerHost().handle({
      ...body(classes),
      read: { ...READ_DEFAULTS, mergeSameShapes: false },
      id: 1,
    });
    expect(many).toMatchObject({ ok: false, failure: { code: 'too-many-classes' } });
  });

  it('never sends a stack trace back', async () => {
    const convert = vi.spyOn(TypeConverter.prototype, 'convert').mockImplementation(() => {
      throw new Error('secret');
    });
    expect(await failureOfHost('1')).toEqual({ code: 'worker-failed' });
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
      void this.host.handle(request).then((response) => {
        this.send(response);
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
