import { afterEach, describe, expect, it, vi } from 'vitest';

import { isHidden } from './LiteralEscaper';
import {
  CodegenError,
  defaultOptions,
  READ_DEFAULTS,
  targetsFor,
  TypeConverter,
  type ConvertRequest,
  type TargetChoice,
  type TargetLanguage,
} from './TypeConverter';
import { timeLimit } from '../../test-timing';

/** Lot 3: a JSON Schema as the source (spec 2.4). */

function choice(target: TargetLanguage): TargetChoice {
  return { target, options: defaultOptions(target) } as TargetChoice;
}

function request(
  target: TargetLanguage,
  text: string,
  source: ConvertRequest['source'] = 'json-schema',
): ConvertRequest {
  return { ...choice(target), text, rootName: 'Root', read: READ_DEFAULTS, source };
}

async function converter(): Promise<TypeConverter> {
  const ready = new TypeConverter();
  await ready.prepare({ source: 'json-schema' });
  return ready;
}

function code(conversion: { files: readonly { content: string }[] }): string {
  return conversion.files.map((file) => file.content).join('\n');
}

function failure(run: () => unknown): CodegenError {
  try {
    run();
  } catch (error) {
    if (error instanceof CodegenError) return error;
    throw error;
  }
  throw new Error('No CodegenError');
}

const ORDER_SCHEMA = JSON.stringify({
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Order',
  type: 'object',
  properties: {
    id: { type: 'integer', format: 'int64' },
    createdAt: { type: 'string', format: 'date-time' },
    status: { enum: ['pending', 'paid'] },
    total: { type: 'number', examples: [42.5] },
    lines: { type: 'array', items: { $ref: '#/$defs/Line' } },
    note: { type: ['string', 'null'] },
    extra: { allOf: [{ type: 'string' }, { minLength: 1 }] },
    remote: { $ref: 'https://example.com/remote.json' },
  },
  required: ['id', 'createdAt', 'status', 'total', 'lines'],
  $defs: {
    Line: {
      type: 'object',
      properties: { sku: { type: 'string' }, quantity: { type: 'integer' } },
      required: ['sku', 'quantity'],
    },
  },
});

describe('TypeConverter, from a JSON Schema (lot 3)', () => {
  it('offers every target but JSON Schema, the example JSON included', () => {
    expect(targetsFor('json-schema')).toEqual([
      'typescript',
      'java',
      'kotlin',
      'csharp',
      'python',
      'go',
      'zod',
      'json-example',
    ]);
  });

  it('writes the schema in every target, with its losses', async () => {
    const ready = await converter();
    for (const target of targetsFor('json-schema')) {
      const conversion = ready.convert(request(target, ORDER_SCHEMA));
      expect(code(conversion).length, target).toBeGreaterThan(0);
      expect(conversion.typeNames.slice(0, 2), target).toEqual(['Order', 'Line']);
      expect(conversion.counts, target).toEqual({
        class: 2,
        record: 0,
        interface: 0,
        type: 0,
        enum: 1,
      });
      expect(conversion.losses, target).toEqual(
        expect.arrayContaining([
          { kind: 'keyword', name: 'allOf' },
          { kind: 'unfollowed-ref', name: 'https://example.com/remote.json' },
        ]),
      );
    }
  });

  it('writes Java classes with Jackson names, enums and dates', async () => {
    const java = code((await converter()).convert(request('java', ORDER_SCHEMA)));
    expect(java).toContain('public class Order');
    expect(java).toContain('private long id;');
    expect(java).toContain('private OffsetDateTime createdAt;');
    expect(java).toContain('private Status status;');
    expect(java).toContain('private List<Line> lines;');
    expect(java).toContain('public static class Line');
    expect(java).toContain('public enum Status');
  });

  it('writes TypeScript with optional and nullable fields', async () => {
    const ts = code((await converter()).convert(request('typescript', ORDER_SCHEMA)));
    expect(ts).toContain('export interface Order {');
    expect(ts).toContain('  lines: Line[];');
    expect(ts).toContain('  note?: string | null;');
    expect(ts).toContain('  sku: string;');
  });

  it('writes the example JSON from the values the schema gives first (spec 2.3)', async () => {
    const example = code((await converter()).convert(request('json-example', ORDER_SCHEMA)));
    const value = JSON.parse(example) as Record<string, unknown>;
    expect(value['total']).toBe(42.5);
    expect(value['status']).toBe('pending');
    expect(value['createdAt']).toBe('2026-01-15T09:30:00Z');
    expect(value['lines']).toEqual([{ sku: 'ABC-123', quantity: 1 }]);
  });

  it('takes no value of the schema but examples, defaults, constants and enums', async () => {
    const schema = JSON.stringify({
      type: 'object',
      properties: {
        secret: { type: 'string', description: 'token-123', pattern: '^token' },
        title: { type: 'string', title: 'Hidden title' },
        kind: { const: 'circle' },
      },
      required: ['secret', 'title', 'kind'],
    });
    const example = code((await converter()).convert(request('json-example', schema)));
    expect(example).not.toContain('token');
    expect(example).not.toContain('Hidden');
    expect(JSON.parse(example)).toEqual({ secret: 'text', title: 'text', kind: 'circle' });
  });

  it('turns the errors of the reader into its own', async () => {
    const ready = await converter();
    const invalid = failure(() => ready.convert(request('java', '{"type": ')));
    expect(invalid.code).toBe('invalid-json');
    expect(invalid.details.issue?.line).toBe(1);
    const unknown = failure(() => ready.convert(request('java', '{"type": "strng"}')));
    expect(unknown.code).toBe('invalid-schema');
    expect(unknown.details.name).toBe('strng');
    expect(failure(() => ready.convert(request('java', '[]'))).code).toBe('invalid-schema');
    expect(failure(() => ready.convert(request('java', '{}'))).code).toBe('no-declaration');
    expect(failure(() => ready.convert(request('java', '  '))).code).toBe('empty');
  });

  it('says when its reader cannot load', async () => {
    const offline = new TypeConverter(undefined, {
      java: () => Promise.reject(new Error('offline')),
      typescript: () => Promise.reject(new Error('offline')),
      'json-schema': () => Promise.reject(new Error('offline')),
    });
    await expect(offline.prepare({ source: 'json-schema' })).rejects.toMatchObject({
      code: 'reader-unavailable',
    });
  });
});

describe('TypeConverter, from a JSON Schema: review fixes', () => {
  it('names a root without title after the main type name of the page', async () => {
    const ready = await converter();
    const schema = JSON.stringify({ type: 'object', properties: { a: { type: 'string' } } });
    const named = ready.convert({ ...request('typescript', schema), rootName: 'Invoice' });
    expect(code(named)).toContain('export interface Invoice {');
    const titled = JSON.stringify({ title: 'Order', type: 'object', properties: {} });
    expect(
      code(ready.convert({ ...request('typescript', titled), rootName: 'Invoice' })),
    ).toContain('export interface Order {');
  });

  it('writes the enum or the alias of a file of definitions without class', async () => {
    const ready = await converter();
    const colors = JSON.stringify({ $defs: { Color: { enum: ['red', 'green'] } } });
    expect(code(ready.convert(request('typescript', colors)))).toContain('Color');
    expect(code(ready.convert(request('java', colors)))).toContain('public enum Color');
    const id = JSON.stringify({ $defs: { Id: { type: 'string' } } });
    expect(code(ready.convert(request('typescript', id)))).toContain('export type Id = string;');
  });

  it('writes the whole example the root gives, and the values of list items', async () => {
    const ready = await converter();
    const root = JSON.stringify({
      type: 'object',
      properties: { a: { type: 'string' } },
      examples: [{ a: 'given' }],
    });
    expect(JSON.parse(code(ready.convert(request('json-example', root))))).toEqual({
      a: 'given',
    });
    const items = JSON.stringify({
      type: 'object',
      properties: { tags: { type: 'array', items: { type: 'string', examples: ['red'] } } },
      required: ['tags'],
    });
    expect(JSON.parse(code(ready.convert(request('json-example', items))))).toEqual({
      tags: ['red'],
    });
  });

  it('gives a Python file a valid module name', async () => {
    const ready = await converter();
    for (const title of ['class', 'import']) {
      const schema = JSON.stringify({ title, type: 'object', properties: {} });
      const [file] = ready.convert(request('python', schema)).files;
      expect(file?.name).toBe(`${title}_.py`);
    }
  });

  it('writes comments that fit a schema as well as a JSON', async () => {
    const ready = await converter();
    const text = JSON.stringify({ type: 'array', items: { type: 'string' } });
    expect(code(ready.convert(request('java', text)))).toContain(
      '// The input holds no object: there is no class to write.',
    );
    const nulls = JSON.stringify({ type: 'object', properties: { a: { type: 'null' } } });
    expect(code(ready.convert(request('go', nulls)))).not.toContain('sample');
  });
});

describe('TypeConverter, JSON to schema to types (non-regression)', () => {
  const SAMPLES = [
    JSON.stringify({
      project: 'Zap',
      released_on: '2026-12-05',
      author: { name: 'LyamML', site: 'https://lyamml.fr' },
      tools: [
        { id: 'pdf-organize', ready: true },
        { id: 'qr-code', ready: true, aliases: ['wifi-qr'] },
      ],
    }),
    JSON.stringify({
      orders: [
        {
          id: 1,
          placed: '2026-03-01',
          paid: true,
          lines: [{ sku: 'a', qty: 2, price: 1.5 }],
          note: 'x',
          tags: ['a'],
        },
        { id: 2, placed: '2026-03-02', paid: false, lines: [{ sku: 'b', qty: 1, price: 2 }] },
      ],
      meta: {
        count: 2,
        next: 'https://example.com/next',
        id: '3f1c2a9e-5b7d-4c8e-9a6f-1d2e3f4a5b6c',
      },
    }),
    JSON.stringify([{ name: 'a', value: 1.5, contact: 'jeanne@example.com' }, { name: 'b' }]),
  ];
  const TARGETS: readonly TargetLanguage[] = [
    'typescript',
    'java',
    'kotlin',
    'csharp',
    'python',
    'go',
    'zod',
  ];

  it('gives the same types from the JSON and from its schema read back', async () => {
    const ready = await converter();
    for (const sample of SAMPLES) {
      const schema = code(ready.convert(request('json-schema', sample, 'json')));
      for (const target of TARGETS) {
        // From a JSON, Java and C# name the items of a root list after it (`List<Root>`):
        // a schema is read once for every target, its items are `RootItem`.
        if (sample.startsWith('[') && (target === 'java' || target === 'csharp')) continue;
        const direct = code(ready.convert(request(target, sample, 'json')));
        const back = code(ready.convert(request(target, schema)));
        expect(back, `${target} of ${sample.slice(0, 40)}`).toBe(direct);
      }
    }
  });
});

describe('TypeConverter, a crafted JSON Schema (spec § 5)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const TRAPS = ['*/', 'a"b', 'a\\b', 'a\nb', '\u2028', '\u202e', '\u2066', '\u200b', '${x}', '`'];

  it('writes only declarations from keys, names and values that try to leave their place', async () => {
    const properties: Record<string, unknown> = {};
    TRAPS.forEach((trap, index) => {
      properties[trap] = { enum: [`${trap}x`, `y${String(index)}`] };
    });
    const schema = JSON.stringify({
      title: 'A */ static { }',
      type: 'object',
      properties,
      $defs: { [TRAPS.join('')]: { type: 'object', properties: { [TRAPS.join('')]: {} } } },
    });
    const ready = await converter();
    for (const target of targetsFor('json-schema')) {
      const output = code(ready.convert(request(target, schema)));
      const hidden = Array.from(output).filter(
        (char) => char !== '\n' && char !== '\t' && isHidden(char),
      );
      expect(hidden, target).toEqual([]);
      expect(output, target).not.toContain('*/ static');
      expect(output, target).not.toContain('\u2028');
    }
  });

  it('never fetches anything, not even an external reference', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const ready = await converter();
    ready.convert(request('java', ORDER_SCHEMA));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refuses a bomb of references before writing anything', async () => {
    const defs: Record<string, unknown> = {};
    for (let index = 0; index < 20; index += 1) {
      const next = { $ref: `#/$defs/d${String(index + 1)}` };
      defs[`d${String(index)}`] = { anyOf: [next, { type: 'array', items: next }] };
    }
    defs['d20'] = { type: 'object', additionalProperties: { $ref: '#/$defs/d0' } };
    const schema = JSON.stringify({
      type: 'object',
      properties: { a: { $ref: '#/$defs/d0' } },
      $defs: defs,
    });
    const ready = await converter();
    const started = Date.now();
    expect(failure(() => ready.convert(request('typescript', schema))).code).toBe('too-complex');
    expect(Date.now() - started).toBeLessThan(timeLimit(2_000));
  });
});
