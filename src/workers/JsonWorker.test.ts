// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TYPESCRIPT_DEFAULTS } from '../engines/codegen/TypeScriptEmitter';
import { CfworkerSchemaValidator } from '../engines/json/CfworkerSchemaValidator';
import { JsonP3QueryEngine } from '../engines/json/JsonP3QueryEngine';
import { JSON_LIMITS } from '../engines/json/JsonLimits';
import type {
  JsonFailure,
  JsonRequest,
  JsonRequestBody,
  JsonResponse,
  JsonWorkerMessage,
  TransformOptions,
} from './jsonProtocol';
import { JsonWorkerClient, JsonWorkerError, type JsonWorkerPort } from './JsonWorkerClient';
import { JsonWorkerHost, MAX_RANGES, type JsonLibraries } from './JsonWorkerHost';

const libraries: JsonLibraries = {
  queryEngine: () => Promise.resolve(new JsonP3QueryEngine()),
  schemaValidator: () => Promise.resolve(new CfworkerSchemaValidator()),
};

const OPTIONS: TransformOptions = { indent: 2, sortKeys: false, separator: '.' };

function host(): JsonWorkerHost {
  return new JsonWorkerHost(libraries, () => new Date('2026-12-05T10:00:00Z'));
}

let nextId = 1;

async function run(body: JsonRequestBody, target = host()): Promise<JsonResponse> {
  const id = nextId;
  nextId += 1;
  return target.handle({ ...body, id });
}

async function result(body: JsonRequestBody, target = host()): Promise<unknown> {
  const response = await run(body, target);
  if (!response.ok) {
    throw new Error(`Failed: ${response.failure.code}`);
  }
  return response.result;
}

async function failure(body: JsonRequestBody, target = host()): Promise<JsonFailure> {
  const response = await run(body, target);
  if (response.ok) {
    throw new Error('Expected a failure');
  }
  return response.failure;
}

describe('JsonWorkerHost', () => {
  it('analyses a valid document', async () => {
    expect(await result({ type: 'analyze', text: '{"a": 1}' })).toMatchObject({
      analysis: { status: 'valid', bytes: 8, duplicates: [] },
      repairable: false,
      lineCount: 1,
    });
  });

  it('sends the tree only when asked for it (U4)', async () => {
    const analysis = (await result({
      type: 'analyze',
      text: ['[1,', '2]'].join(String.fromCharCode(10)),
    })) as {
      analysis: object;
      lineCount: number;
    };
    expect(analysis.analysis).not.toHaveProperty('root');
    expect(analysis.lineCount).toBe(2);
    expect(await result({ type: 'tree', text: '[1]' })).toMatchObject({
      root: { kind: 'array', items: [{ kind: 'number', raw: '1' }] },
    });
  });

  it('builds the first table, a chosen one, or the first again when the choice is gone', async () => {
    const text = '{"a": [{"x": 1}], "b": [{"y": 2}], "c": 3}';
    expect(await result({ type: 'table', text })).toMatchObject({
      table: { location: ['a'] },
      first: true,
    });
    expect(await result({ type: 'table', text, location: ['b'] })).toMatchObject({
      table: { location: ['b'], columns: ['y'] },
      first: false,
    });
    expect(await result({ type: 'table', text, location: ['c'] })).toMatchObject({
      table: { location: ['a'] },
      first: true,
    });
    expect(await result({ type: 'table', text: '[1]' })).toEqual({ first: true });
    // The first table, chosen in the tree, is still the first one.
    expect(await result({ type: 'table', text, location: ['a'] })).toMatchObject({ first: true });
  });

  it('says whether an invalid document can be repaired', async () => {
    expect(await result({ type: 'analyze', text: "{'a': 1,}" })).toMatchObject({
      analysis: { status: 'invalid', issue: { code: 'single-quotes', line: 1, column: 2 } },
      repairable: true,
    });
    expect(await result({ type: 'analyze', text: '{"a" 1 2}' })).toMatchObject({
      repairable: false,
    });
  });

  it('refuses a text over 10 MB or nested too deep (E4, E5)', async () => {
    const big = `"${'a'.repeat(JSON_LIMITS.maxBytes)}"`;
    expect(await failure({ type: 'analyze', text: big })).toEqual({
      code: 'too-large',
      bytes: JSON_LIMITS.maxBytes + 2,
      which: 'document',
    });
    const deep = '['.repeat(JSON_LIMITS.maxDepth + 1) + ']'.repeat(JSON_LIMITS.maxDepth + 1);
    expect(await failure({ type: 'analyze', text: deep })).toEqual({
      code: 'too-deep',
      which: 'document',
    });
  });

  it('formats, minifies and sorts, numbers kept as written', async () => {
    const text = '{"b": 1.0, "a": [12345678901234567890]}';
    expect(
      await result({ type: 'transform', text, transform: 'format', options: OPTIONS }),
    ).toEqual({
      text: '{\n  "b": 1.0,\n  "a": [\n    12345678901234567890\n  ]\n}',
    });
    expect(
      await result({
        type: 'transform',
        text,
        transform: 'minify',
        options: { ...OPTIONS, sortKeys: true },
      }),
    ).toEqual({ text: '{"a":[12345678901234567890],"b":1.0}' });
  });

  it('flattens and rebuilds', async () => {
    const flat = await result({
      type: 'transform',
      text: '{"author": {"name": "L"}}',
      transform: 'flatten',
      options: OPTIONS,
    });
    expect(flat).toEqual({ text: '{\n  "author.name": "L"\n}' });
    expect(
      await result({
        type: 'transform',
        text: '{"author_name": "L"}',
        transform: 'unflatten',
        options: { ...OPTIONS, separator: '_' },
      }),
    ).toEqual({ text: '{\n  "author": {\n    "name": "L"\n  }\n}' });
  });

  it('refuses a forbidden key or a conflict when rebuilding (E7, E8)', async () => {
    expect(
      await failure({
        type: 'transform',
        text: '{"a.__proto__.b": 1}',
        transform: 'unflatten',
        options: OPTIONS,
      }),
    ).toEqual({ code: 'forbidden-key', key: 'a.__proto__.b' });
    expect(
      await failure({
        type: 'transform',
        text: '{\n"a": 1,\n"a.b": 2}',
        transform: 'unflatten',
        options: OPTIONS,
      }),
    ).toMatchObject({ code: 'flat-conflict', key: 'a', lines: [2, 3] });
    expect(
      await failure({ type: 'transform', text: '[1]', transform: 'unflatten', options: OPTIONS }),
    ).toEqual({ code: 'not-flat' });
    expect(({} as Record<string, unknown>)['b']).toBeUndefined();
  });

  it('escapes and unescapes', async () => {
    expect(
      await result({ type: 'transform', text: '{"a": 1}', transform: 'escape', options: OPTIONS }),
    ).toEqual({ text: '"{\\"a\\": 1}"' });
    expect(
      await result({
        type: 'transform',
        text: '{\\"a\\": 1}',
        transform: 'unescape',
        options: OPTIONS,
      }),
    ).toEqual({ text: '{"a": 1}' });
    expect(
      await failure({ type: 'transform', text: '"\\q"', transform: 'unescape', options: OPTIONS }),
    ).toEqual({ code: 'not-escaped' });
  });

  it('names the limit an escape, an unescape or a rebuild runs into', async () => {
    const backslashes = String.fromCharCode(92).repeat(6_000_000);
    expect(
      await failure({
        type: 'transform',
        text: `"${backslashes}"`,
        transform: 'escape',
        options: OPTIONS,
      }),
    ).toMatchObject({ code: 'too-large', which: 'document' });
    expect(
      await failure({
        type: 'transform',
        text: 'a'.repeat(JSON_LIMITS.maxBytes + 1),
        transform: 'unescape',
        options: OPTIONS,
      }),
    ).toEqual({ code: 'too-large', bytes: JSON_LIMITS.maxBytes + 1, which: 'document' });
    expect(
      await failure({
        type: 'transform',
        text: JSON.stringify({ [Array(1000).fill('a').join('.')]: 1 }),
        transform: 'unflatten',
        options: OPTIONS,
      }),
    ).toEqual({ code: 'too-deep', which: 'document' });
  });

  it('refuses to flatten a key that would not come back the same', async () => {
    expect(
      await failure({
        type: 'transform',
        text: '{"a.b": 1}',
        transform: 'flatten',
        options: OPTIONS,
      }),
    ).toEqual({ code: 'flat-ambiguous', key: 'a.b' });
  });

  it('repairs, or says it cannot', async () => {
    expect(
      await result({ type: 'transform', text: "{'a': 1,}", transform: 'repair', options: OPTIONS }),
    ).toMatchObject({
      text: '{"a": 1}',
      changes: [{ kind: 'single-quotes' }, { kind: 'trailing-comma' }],
    });
    expect(
      await failure({ type: 'transform', text: '{"a" 1}', transform: 'repair', options: OPTIONS }),
    ).toEqual({ code: 'not-repairable' });
  });

  it('refuses to rewrite an invalid or empty document', async () => {
    expect(
      await failure({ type: 'transform', text: '{', transform: 'format', options: OPTIONS }),
    ).toMatchObject({ code: 'invalid-json', which: 'document', issue: { code: 'unexpected-end' } });
    expect(
      await failure({ type: 'transform', text: ' ', transform: 'escape', options: OPTIONS }),
    ).toEqual({ code: 'empty', which: 'document' });
  });

  it('counts the alias of a root that is not an object among the types', async () => {
    expect(
      await result({
        type: 'typescript',
        text: '[{"a": 1}]',
        rootName: 'Root',
        options: TYPESCRIPT_DEFAULTS,
      }),
    ).toMatchObject({ count: 2 });
    expect(
      await result({
        type: 'typescript',
        text: '1',
        rootName: 'Root',
        options: TYPESCRIPT_DEFAULTS,
      }),
    ).toMatchObject({ count: 1 });
  });

  it('writes TypeScript and counts the interfaces', async () => {
    expect(
      await result({
        type: 'typescript',
        text: '{"author": {"name": "L"}}',
        rootName: 'Root',
        options: TYPESCRIPT_DEFAULTS,
      }),
    ).toEqual({
      code: 'export interface Root {\n  author: Author;\n}\n\nexport interface Author {\n  name: string;\n}\n',
      count: 2,
    });
  });

  it('writes a schema from the document', async () => {
    const { code } = (await result({ type: 'schema', text: '{"a": 1}' })) as { code: string };
    expect(JSON.parse(code)).toMatchObject({ type: 'object', required: ['a'] });
  });

  it('writes a schema that its own document passes', async () => {
    const text = JSON.stringify({
      at: ['2026-12-06T10:00Z', '2026-12-06T10:00:00Z'],
      day: ['2026-02-31', '2026-02-28'],
      mail: ['a,b@c.de', 'éa@example.com', 'a@example.com'],
      site: ['http://[::1', 'https://exämple.com', 'https://example.com'],
    });
    const { code } = (await result({ type: 'schema', text })) as { code: string };

    expect(await result({ type: 'validate', text, schema: code })).toMatchObject({
      report: { valid: true },
    });
    for (const value of ['2026-12-06T10:00:00Z', '2026-02-28', 'a@example.com']) {
      const single = JSON.stringify({ value });
      const schema = ((await result({ type: 'schema', text: single })) as { code: string }).code;
      expect(schema).toContain('"format"');
      expect(await result({ type: 'validate', text: single, schema })).toMatchObject({
        report: { valid: true },
      });
    }
  });

  it('runs a query, with values or paths, and marks what it found', async () => {
    const text = '{"tools": [{"id": "a"}, {"id": "b"}]}';
    expect(
      await result({ type: 'query', text, expression: '$.tools[*].id', output: 'values' }),
    ).toEqual({
      text: '[\n  "a",\n  "b"\n]',
      count: 2,
      ranges: [
        { offset: 18, length: 3 },
        { offset: 31, length: 3 },
      ],
    });
    expect(
      await result({ type: 'query', text, expression: '$.tools[0].id', output: 'paths' }),
    ).toMatchObject({ text: "[\n  \"$['tools'][0]['id']\"\n]", count: 1 });
    expect(await result({ type: 'query', text, expression: '$.none', output: 'values' })).toEqual({
      text: '[]',
      count: 0,
      ranges: [],
    });
  });

  it('marks a thousand values at most', async () => {
    const text = JSON.stringify(Array.from({ length: MAX_RANGES + 5 }, (_, index) => index));
    const found = (await result({ type: 'query', text, expression: '$[*]', output: 'values' })) as {
      count: number;
      ranges: unknown[];
    };
    expect(found.count).toBe(MAX_RANGES + 5);
    expect(found.ranges).toHaveLength(MAX_RANGES);
  });

  it('reports the column of a query error (E11)', async () => {
    expect(
      await failure({ type: 'query', text: '{}', expression: "$['tools", output: 'values' }),
    ).toEqual({ code: 'query-syntax', column: 4 });
  });

  it('validates with lines and short paths', async () => {
    const text = '{\n  "tools": [\n    {"id": 1}\n  ]\n}';
    const schema =
      '{"$schema": "https://json-schema.org/draft/2020-12/schema", "type": "object", "properties": {"tools": {"type": "array", "items": {"type": "object", "properties": {"id": {"type": "string"}}}}}}';
    expect(await result({ type: 'validate', text, schema })).toEqual({
      report: {
        valid: false,
        draft: '2020-12',
        draftFromSchema: true,
        total: 1,
        issues: [
          {
            keyword: 'type',
            path: '$.tools[0].id',
            params: { expected: ['string'], actual: 'integer' },
            line: 3,
          },
        ],
      },
    });
  });

  it('names the schema when it is broken, external or invalid (E14, E15)', async () => {
    expect(await failure({ type: 'validate', text: '{}', schema: '{' })).toMatchObject({
      code: 'invalid-json',
      which: 'schema',
    });
    expect(
      await failure({ type: 'validate', text: '{}', schema: '{"$ref": "https://evil.test/s"}' }),
    ).toEqual({ code: 'external-ref', ref: 'https://evil.test/s' });
    expect(await failure({ type: 'validate', text: '{}', schema: '1' })).toEqual({
      code: 'schema-invalid',
    });
    const words = { text: 't', email: 'u@example.com' };
    const options = { properties: 'all', arrayItems: 1, words } as const;
    expect(await failure({ type: 'sample', schema: '{"$ref": "#/%ZZ"}', options })).toEqual({
      code: 'schema-invalid',
    });
    expect(await failure({ type: 'validate', text: '1', schema: '{"$ref": "#"}' })).toEqual({
      code: 'schema-loop',
    });
  });

  it('says when the example was cut', async () => {
    const options = {
      properties: 'all',
      arrayItems: 1,
      words: { text: 't', email: 'u@example.com' },
    } as const;
    expect(
      await result({ type: 'sample', schema: '{"type": "array", "minItems": 3000000}', options }),
    ).toMatchObject({ truncated: true, report: { valid: false } });
    expect(await result({ type: 'sample', schema: '{"type": "integer"}', options })).toMatchObject({
      text: '0',
      truncated: false,
    });
  });

  it('creates an example from a schema and checks it', async () => {
    const schema =
      '{"type": "object", "required": ["day", "mail"], "properties": {"day": {"type": "string", "format": "date"}, "mail": {"type": "string", "format": "email"}, "code": {"type": "string", "pattern": "^[0-9]+$"}}}';
    expect(
      await result({
        type: 'sample',
        schema,
        options: {
          properties: 'all',
          arrayItems: 1,
          words: { text: 'texte', email: 'u@example.com' },
        },
      }),
    ).toMatchObject({
      text: '{\n  "day": "2026-12-05",\n  "mail": "u@example.com",\n  "code": "texte"\n}',
      report: { valid: false, issues: [{ keyword: 'pattern', path: '$.code', line: 4 }] },
    });
  });

  it('reads each text once', async () => {
    const parse = vi.fn(() => libraries.queryEngine());
    const target = new JsonWorkerHost({ ...libraries, queryEngine: parse });
    const text = '{"a": 1}';
    await run({ type: 'analyze', text }, target);
    await run({ type: 'query', text, expression: '$.a', output: 'values' }, target);
    await run({ type: 'query', text, expression: '$', output: 'values' }, target);
    expect(parse).toHaveBeenCalledTimes(2);
  });

  it('loads the libraries a request needs before it starts, so loading is not timed', async () => {
    const queryEngine = vi.fn(() => libraries.queryEngine());
    const schemaValidator = vi.fn(() => libraries.schemaValidator());
    const target = new JsonWorkerHost({ queryEngine, schemaValidator });
    await target.prepare('analyze');
    expect(queryEngine).not.toHaveBeenCalled();
    await target.prepare('query');
    await target.prepare('sample');
    expect(queryEngine).toHaveBeenCalledTimes(1);
    expect(schemaValidator).toHaveBeenCalledTimes(1);
    const broken = new JsonWorkerHost({
      ...libraries,
      queryEngine: () => Promise.reject(new Error('offline')),
    });
    await expect(broken.prepare('query')).resolves.toBeUndefined();
  });

  it('answers with a code only when something unexpected breaks', async () => {
    const broken = new JsonWorkerHost({
      ...libraries,
      queryEngine: () => Promise.reject(new Error('secret content')),
    });
    expect(
      await failure({ type: 'query', text: '{}', expression: '$', output: 'values' }, broken),
    ).toEqual({ code: 'worker-failed' });
  });

  it('keeps __proto__ as a key everywhere', async () => {
    const text = '{"__proto__": {"x": 1}, "a": {"b": 2}}';
    await run({ type: 'analyze', text });
    await run({
      type: 'transform',
      text,
      transform: 'format',
      options: { ...OPTIONS, sortKeys: true },
    });
    await run({ type: 'transform', text, transform: 'flatten', options: OPTIONS });
    await run({ type: 'typescript', text, rootName: 'Root', options: TYPESCRIPT_DEFAULTS });
    await run({ type: 'schema', text });
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
  });
});

/** Stands in for a real Worker: same message flow, same thread. */
class InProcessPort implements JsonWorkerPort {
  terminated = false;
  /** Starts every request and never answers, like a worker stuck on a crafted input. */
  silent = false;
  readonly received: JsonRequest[] = [];
  private message: ((event: MessageEvent<JsonWorkerMessage>) => void) | undefined;
  private failure: (() => void) | undefined;

  constructor(private readonly target: JsonWorkerHost) {}

  postMessage(request: JsonRequest): void {
    this.received.push(request);
    this.send({ id: request.id, kind: 'started' });
    if (!this.silent) {
      void this.target.handle(request).then((response) => {
        this.send(response);
      });
    }
  }

  addEventListener(
    type: 'message' | 'error',
    listener: (event: MessageEvent<JsonWorkerMessage>) => void,
  ): void {
    if (type === 'message') {
      this.message = listener;
    } else {
      this.failure = listener as () => void;
    }
  }

  crash(): void {
    this.failure?.();
  }

  terminate(): void {
    this.terminated = true;
  }

  private send(message: JsonWorkerMessage): void {
    if (!this.terminated) {
      this.message?.({ data: message } as MessageEvent<JsonWorkerMessage>);
    }
  }
}

describe('JsonWorkerClient', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function setUp() {
    const ports: InProcessPort[] = [];
    const control = { stuck: false };
    const client = new JsonWorkerClient(() => {
      const port = new InProcessPort(host());
      port.silent = control.stuck;
      ports.push(port);
      return port;
    });
    return { client, ports, control };
  }

  async function failureOf(promise: Promise<unknown>): Promise<JsonFailure> {
    try {
      await promise;
    } catch (error) {
      if (error instanceof JsonWorkerError) {
        return error.failure;
      }
      throw error;
    }
    throw new Error('Expected a failure');
  }

  it('gives the result of a request', async () => {
    const { client } = setUp();
    expect(await client.request({ type: 'analyze', text: '[]' })).toMatchObject({
      analysis: { status: 'valid' },
    });
  });

  it('rejects with the failure of the worker', async () => {
    const { client } = setUp();
    expect(
      await failureOf(
        client.request({ type: 'query', text: '{}', expression: '$[', output: 'values' }),
      ),
    ).toMatchObject({ code: 'query-syntax' });
  });

  it('replaces a waiting request of the same kind, not the others', async () => {
    const { client, control } = setUp();
    control.stuck = true;
    const first = client.request({ type: 'analyze', text: '1' });
    const query = client.request({ type: 'query', text: '1', expression: '$', output: 'values' });
    const second = client.request({ type: 'analyze', text: '2' });
    expect(await failureOf(first)).toEqual({ code: 'superseded' });
    client.dispose();
    expect(await failureOf(second)).toEqual({ code: 'worker-failed' });
    expect(await failureOf(query)).toEqual({ code: 'worker-failed' });
  });

  it('keeps one request of a kind in the worker and sends only the latest after it', async () => {
    const { client, ports } = setUp();
    const first = client.request({ type: 'analyze', text: '1' });
    const second = client.request({ type: 'analyze', text: '2' });
    const third = client.request({ type: 'analyze', text: '3' });
    const query = client.request({ type: 'query', text: '1', expression: '$', output: 'values' });

    expect(await failureOf(first)).toEqual({ code: 'superseded' });
    expect(await failureOf(second)).toEqual({ code: 'superseded' });
    expect(await third).toMatchObject({ analysis: { status: 'valid' } });
    expect(await query).toMatchObject({ count: 1 });
    expect(ports[0]?.received.map((request) => ('text' in request ? request.text : ''))).toEqual([
      '1',
      '1',
      '3',
    ]);
  });

  it('stops a query past 2 s and starts a fresh worker for the rest (E12)', async () => {
    vi.useFakeTimers();
    const { client, ports, control } = setUp();
    control.stuck = true;
    const query = client.request({ type: 'query', text: '[]', expression: '$', output: 'values' });
    const analysis = client.request({ type: 'analyze', text: '[]' });
    control.stuck = false;
    const failed = failureOf(query);
    await vi.advanceTimersByTimeAsync(JSON_LIMITS.queryTimeoutMs);
    expect(await failed).toEqual({ code: 'timeout', kind: 'query' });
    expect(ports[0]?.terminated).toBe(true);
    expect(ports).toHaveLength(2);
    expect(await analysis).toMatchObject({ analysis: { status: 'valid' } });
  });

  it('does not run a replaced request again after a restart', async () => {
    vi.useFakeTimers();
    const { client, ports, control } = setUp();
    control.stuck = true;
    const first = client.request({ type: 'validate', text: '{}', schema: '{}' });
    void failureOf(first);
    const second = client.request({ type: 'validate', text: '{}', schema: '{}' });
    const failed = failureOf(second);
    // The replaced request is stuck: past its limit the worker is stopped, and only the
    // request still wanted starts again in the fresh one.
    await vi.advanceTimersByTimeAsync(JSON_LIMITS.validateTimeoutMs);
    expect(ports).toHaveLength(2);
    expect(ports[1]?.received.map((request) => request.type)).toEqual(['validate']);
    await vi.advanceTimersByTimeAsync(JSON_LIMITS.validateTimeoutMs);
    expect(await failed).toEqual({ code: 'timeout', kind: 'validate' });
  });

  it('fails every waiting request when the worker crashes', async () => {
    const { client, ports, control } = setUp();
    control.stuck = true;
    const pending = client.request({ type: 'schema', text: '{}' });
    ports[0]?.crash();
    expect(await failureOf(pending)).toEqual({ code: 'worker-failed' });
  });

  it('ignores messages from a worker it stopped', async () => {
    vi.useFakeTimers();
    const { client, ports, control } = setUp();
    control.stuck = true;
    const pending = client.request({ type: 'analyze', text: '1' });
    const failed = failureOf(pending);
    await vi.advanceTimersByTimeAsync(JSON_LIMITS.parseTimeoutMs);
    expect(await failed).toMatchObject({ code: 'timeout' });
    ports[0]?.crash();
    expect(ports).toHaveLength(1);
  });
});
