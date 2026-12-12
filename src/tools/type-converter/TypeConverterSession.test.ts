// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CodegenWorkerError } from '../../workers/CodegenWorkerClient';
import { InProcessCodegen } from './testWorker';
import {
  reverseOf,
  shownFile,
  swapPlan,
  TYPING_PAUSE_MS,
  TypeConverterSession,
  type CodegenRequester,
} from './TypeConverterSession';

const JSON_TEXT = '{"id": 1, "name": "Zap", "owner": {"login": "lyamml"}}';

let worker: InProcessCodegen;

function start(text = JSON_TEXT, requester: CodegenRequester = worker): TypeConverterSession {
  const session = new TypeConverterSession(requester, { text, target: 'java' });
  session.start();
  return session;
}

async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

function firstFile(session: TypeConverterSession): string {
  return session.getState().output?.files[0]?.content ?? '';
}

beforeEach(() => {
  vi.useFakeTimers();
  worker = new InProcessCodegen();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('TypeConverterSession', () => {
  it('converts the JSON it starts with into the chosen language (nominal)', async () => {
    const session = start();
    expect(session.getState().pending).toBe(true);
    await settle();
    const state = session.getState();
    expect(state.pending).toBe(false);
    expect(state.output).toMatchObject({ target: 'java', types: 2 });
    expect(firstFile(session)).toContain('public class Root');
    expect(firstFile(session)).toContain('public static class Owner');
  });

  it('converts typing after a pause, once', async () => {
    const session = start();
    await settle();
    session.setText('{"a": 1}');
    session.setText('{"a": 1, "b": true}');
    expect(worker.requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(worker.requests).toHaveLength(2);
    expect(firstFile(session)).toContain('private boolean b;');
  });

  it('writes again at once in another language (A1)', async () => {
    const session = start();
    await settle();
    session.setTarget('go');
    session.setTarget('go');
    await settle();
    expect(worker.requests).toHaveLength(2);
    expect(session.getState().output?.target).toBe('go');
    expect(firstFile(session)).toContain('type Root struct');
  });

  it('keeps the options of each language for the session (A1)', async () => {
    const session = start();
    await settle();
    session.changeOptions('java', { style: 'record' });
    await settle();
    expect(firstFile(session)).toContain('public record Root(');
    session.changeOptions('kotlin', { mutable: true });
    await settle();
    expect(worker.requests).toHaveLength(2);
    session.setTarget('kotlin');
    await settle();
    expect(firstFile(session)).toContain('var id');
    session.setTarget('java');
    await settle();
    expect(firstFile(session)).toContain('public record Root(');
  });

  it('renames the main type after a pause', async () => {
    const session = start();
    await settle();
    session.setRootName('Project');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(firstFile(session)).toContain('public class Project');
  });

  it('reads again when a reading option changes', async () => {
    const session = start('{"at": "2026-12-06T10:00:00Z"}');
    await settle();
    expect(firstFile(session)).toContain('OffsetDateTime');
    session.changeRead({ dates: false });
    await settle();
    expect(firstFile(session)).not.toContain('OffsetDateTime');
    expect(session.getState().read.dates).toBe(false);
  });

  it('shows the files one by one, back to the first when there are fewer (A3)', async () => {
    const session = start();
    await settle();
    session.changeOptions('java', { files: 'separate' });
    await settle();
    expect(session.getState().output?.files.map((file) => file.name)).toEqual([
      'Root.java',
      'Owner.java',
    ]);
    session.selectFile('Owner.java');
    expect(shownFile(session.getState())?.name).toBe('Owner.java');
    session.changeOptions('java', { files: 'nested' });
    await settle();
    expect(shownFile(session.getState())?.name).toBe('Root.java');
  });

  it('keeps the file shown by its name when a new class comes before it (review of lot 1)', async () => {
    const session = start();
    await settle();
    session.changeOptions('java', { files: 'separate' });
    await settle();
    session.selectFile('Owner.java');
    session.replaceText('{"aa": {"x": 1}, "id": 1, "owner": {"login": "lyamml"}}');
    await settle();
    expect(session.getState().output?.files.map((file) => file.name)).toEqual([
      'Root.java',
      'Aa.java',
      'Owner.java',
    ]);
    expect(shownFile(session.getState())?.name).toBe('Owner.java');
  });

  it('asks nothing of the worker before it is started (React may build it twice)', async () => {
    const session = new TypeConverterSession(worker, { text: JSON_TEXT, target: 'java' });
    await settle();
    expect(worker.requests).toHaveLength(0);
    session.start();
    await settle();
    expect(worker.requests).toHaveLength(1);
  });

  it('says the output is on its way as soon as the text or the name changes', async () => {
    const session = start();
    await settle();
    session.setText('{"a": 1}');
    expect(session.getState().pending).toBe(true);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState().pending).toBe(false);
    session.setRootName('Order');
    expect(session.getState().pending).toBe(true);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState().pending).toBe(false);
  });

  it('keeps the last valid output, greyed, while the JSON is broken (E1)', async () => {
    const session = start();
    await settle();
    const before = firstFile(session);
    session.replaceText('{"id": 1,');
    await settle();
    const state = session.getState();
    expect(state.stale).toBe(true);
    expect(state.issue).toBeDefined();
    expect(state.failure).toBeUndefined();
    expect(firstFile(session)).toBe(before);
    session.replaceText(JSON_TEXT);
    await settle();
    expect(session.getState().stale).toBe(false);
    expect(session.getState().issue).toBeUndefined();
  });

  it('shows nothing for an empty text (E2)', async () => {
    const session = start();
    await settle();
    session.replaceText('   ');
    expect(session.getState()).toMatchObject({ pending: false, stale: false });
    expect(session.getState().output).toBeUndefined();
    expect(worker.requests).toHaveLength(1);
  });

  it('tells a limit, the last output kept (E3 to E6)', async () => {
    const session = start();
    await settle();
    session.replaceText('['.repeat(70) + ']'.repeat(70));
    await settle();
    expect(session.getState()).toMatchObject({ failure: { code: 'too-deep' }, stale: true });
  });

  it('tells a fault with no output before it', async () => {
    const session = start('{"a": ');
    await settle();
    expect(session.getState().stale).toBe(false);
    expect(session.getState().output).toBeUndefined();
    expect(session.getState().issue).toBeDefined();
  });

  it('turns an unknown error into a worker failure', async () => {
    const session = start(JSON_TEXT, { request: () => Promise.reject(new Error('boom')) });
    await settle();
    expect(session.getState().failure).toEqual({ code: 'worker-failed' });
  });

  it('ignores a superseded request', async () => {
    const failing: CodegenRequester = {
      request: () => Promise.reject(new CodegenWorkerError({ code: 'superseded' })),
    };
    const session = start(JSON_TEXT, failing);
    await settle();
    expect(session.getState().pending).toBe(true);
    expect(session.getState().failure).toBeUndefined();
  });

  it('drops an older answer', async () => {
    const resolvers: (() => void)[] = [];
    const slow: CodegenRequester = {
      request: (body) =>
        new Promise((resolve) => {
          resolvers.push(() => {
            resolve({
              files: [{ name: 'x', content: body.text }],
              types: 1,
              losses: [],
              typeNames: [],
            });
          });
        }),
    };
    const session = start('{"a": 1}', slow);
    session.replaceText('{"b": 2}');
    resolvers[1]?.();
    await settle();
    resolvers[0]?.();
    await settle();
    expect(firstFile(session)).toBe('{"b": 2}');
  });

  it('shows and clears a notice about a file', async () => {
    const session = start();
    await settle();
    session.showNotice({ code: 'first-only' });
    expect(session.getState().notice).toEqual({ code: 'first-only' });
    session.setText('{}');
    expect(session.getState().notice).toBeUndefined();
  });

  it('tells its listeners, and stops once disposed', async () => {
    const session = start();
    const listener = vi.fn();
    const unsubscribe = session.subscribe(listener);
    await settle();
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    listener.mockClear();
    session.setTarget('go');
    expect(listener).not.toHaveBeenCalled();
    session.dispose();
    session.setText('{"z": 1}');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState().text).not.toBe('{"z": 1}');
  });
});

const JAVA = 'public record Point(int x, int y) {}';

const EXAMPLE_TS = 'interface A { a: string }';

describe('TypeConverterSession, from code (lot 2)', () => {
  it('detects the language of the text, and starts from code on an example JSON', async () => {
    const session = start(JAVA);
    expect(session.getState()).toMatchObject({ source: 'java', target: 'json-example' });
    await vi.waitFor(() => {
      expect(session.getState().output).toBeDefined();
    });
    expect(session.getState().output).toMatchObject({
      source: 'java',
      typeNames: ['Point'],
      counts: { record: 1 },
    });
    expect(worker.requests[0]).toMatchObject({ source: 'java', fieldNames: 'json' });
  });

  it('keeps a target the new source can have, and changes one it cannot', async () => {
    const session = start();
    session.setTarget('typescript');
    session.replaceText(JAVA);
    expect(session.getState().target).toBe('typescript');
    session.setTarget('kotlin');
    session.replaceText(JSON_TEXT);
    expect(session.getState()).toMatchObject({ source: 'json', target: 'kotlin' });
    session.setSource('java');
    session.setTarget('json-example');
    session.setSource('json');
    expect(session.getState().target).toBe('java');
    await settle();
  });

  it('keeps the target chosen while another source passes by (review of lot 2, U1)', async () => {
    const session = start();
    session.setTarget('python');
    session.replaceText(JAVA);
    expect(session.getState().target).toBe('python');
    session.replaceText(EXAMPLE_TS);
    expect(session.getState()).toMatchObject({ source: 'typescript', target: 'python' });
    session.setTarget('java');
    session.replaceText(JAVA);
    expect(session.getState().target).toBe('json-example');
    session.replaceText(JSON_TEXT);
    expect(session.getState()).toMatchObject({ source: 'json', target: 'java' });
    await settle();
  });

  it('keeps a JSON a JSON while a brace is missing, with its fault (U1)', async () => {
    const session = start();
    session.setTarget('kotlin');
    await settle();
    session.setText(JSON_TEXT.slice(1));
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    await settle();
    expect(session.getState()).toMatchObject({ source: 'json', target: 'kotlin', stale: true });
    expect(session.getState().issue).toMatchObject({ line: 1 });
    session.setText(JSON_TEXT);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    await settle();
    expect(session.getState()).toMatchObject({ source: 'json', target: 'kotlin', stale: false });
    // Code is still told from a JSON.
    session.replaceText('interface A { a: string }');
    expect(session.getState().source).toBe('typescript');
  });

  it('brings the pair back when the text goes back after ⇄ (Ctrl Z, U1)', async () => {
    const session = start();
    session.setTarget('typescript');
    await settle();
    const plan = swapPlan(session.getState());
    if (plan === undefined) throw new Error('no plan');
    session.applySwap(plan);
    expect(session.getState()).toMatchObject({ source: 'typescript', target: 'json-example' });
    await settle();
    session.setText(JSON_TEXT);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState()).toMatchObject({ source: 'json', target: 'typescript' });
    await settle();
  });

  it('refuses a target the source cannot have (U2)', async () => {
    const session = start();
    session.setTarget('json-example');
    expect(session.getState().target).toBe('java');
    session.replaceText(JAVA);
    session.setTarget('java');
    expect(session.getState().target).toBe('json-example');
    await settle();
  });

  it('lets an example, a file or an alias give the source, detection after (U2)', async () => {
    const session = start(JAVA);
    session.setSource('typescript');
    session.replaceText(JSON_TEXT);
    expect(session.getState()).toMatchObject({ source: 'json', sourceChosen: false });
    session.setSource('typescript');
    session.replaceText('"a": 1', 'json');
    expect(session.getState()).toMatchObject({ source: 'json', sourceChosen: false });
    await settle();
  });

  it('writes the example JSON with the keys of the JSON, whatever "Field names" says (U3)', async () => {
    const session = start(JAVA);
    session.setFieldNames('source');
    await settle();
    expect(worker.requests.at(-1)).toMatchObject({ target: 'json-example', fieldNames: 'json' });
    session.setTarget('typescript');
    await settle();
    expect(worker.requests.at(-1)).toMatchObject({ target: 'typescript', fieldNames: 'source' });
  });

  it('holds a source chosen by hand until the text is emptied', async () => {
    const session = start(JAVA);
    session.setSource('typescript');
    session.setText('{"a": 1}');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState()).toMatchObject({ source: 'typescript', sourceChosen: true });
    session.replaceText('');
    expect(session.getState()).toMatchObject({ sourceChosen: false, detected: { kind: 'empty' } });
    session.replaceText('{"a": 1}');
    expect(session.getState().source).toBe('json');
    await settle();
  });

  it('sends nothing for a language Zap does not read', async () => {
    const session = start('package main\n\ntype Tool struct {\n  ID string\n}\n');
    await settle();
    expect(session.getState()).toMatchObject({
      source: undefined,
      detected: { kind: 'unsupported', language: 'go' },
      output: undefined,
    });
    expect(worker.requests).toHaveLength(0);
    session.replaceText('public record A(int a) {}');
    expect(session.getState().target).toBe('json-example');
    session.replaceText('hello there');
    expect(session.getState()).toMatchObject({ source: undefined, target: 'java' });
  });

  it('passes the reading options and the field names on', async () => {
    const session = start(JAVA);
    session.setTarget('typescript');
    await settle();
    session.changeSourceRead({ nullableObjects: true });
    session.setFieldNames('source');
    await settle();
    expect(worker.requests.at(-1)).toMatchObject({
      sourceRead: { nullableObjects: true, optionalAsOptional: true },
      fieldNames: 'source',
    });
  });

  it('knows the reverse of a direction only when Zap reads what it writes', () => {
    expect(reverseOf({ source: 'json', target: 'java' })).toEqual({
      source: 'java',
      target: 'json-example',
    });
    expect(reverseOf({ source: 'java', target: 'json-example' })).toEqual({
      source: 'json',
      target: 'java',
    });
    expect(reverseOf({ source: 'java', target: 'typescript' })).toEqual({
      source: 'typescript',
      target: 'java',
    });
    expect(reverseOf({ source: 'json', target: 'kotlin' })).toBeUndefined();
    expect(reverseOf({ source: 'typescript', target: 'zod' })).toBeUndefined();
  });

  it('swaps only an output of the text and direction shown (A13)', async () => {
    const session = start();
    expect(swapPlan(session.getState())).toBeUndefined();
    await settle();
    const plan = swapPlan(session.getState());
    expect(plan).toMatchObject({ source: 'java', target: 'json-example' });
    expect(plan?.text).toContain('public class Root');
    session.setTarget('go');
    expect(swapPlan(session.getState())).toBeUndefined();
    session.setTarget('java');
    await settle();
    session.applySwap(swapPlan(session.getState()) ?? { source: 'json', target: 'java', text: '' });
    expect(session.getState()).toMatchObject({
      source: 'java',
      target: 'json-example',
      sourceChosen: false,
    });
    await vi.waitFor(() => {
      expect(firstFile(session)).toContain('"name": "Jeanne Martin"');
    });
  });
});

const SCHEMA = JSON.stringify(
  {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'Tool',
    type: 'object',
    properties: { id: { type: 'string' }, ready: { type: 'boolean' } },
    required: ['id', 'ready'],
  },
  null,
  2,
);

/** The schema reader is loaded on first use: the answer takes more than one turn. */
async function done(session: TypeConverterSession): Promise<void> {
  await vi.waitFor(() => {
    expect(session.getState().pending).toBe(false);
  });
}

describe('TypeConverterSession, from a JSON Schema (lot 3)', () => {
  it('detects a schema pasted over a JSON, and a JSON pasted over a schema', async () => {
    const session = start();
    await settle();
    session.setText(SCHEMA);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    await done(session);
    expect(session.getState()).toMatchObject({ source: 'json-schema', target: 'java' });
    expect(firstFile(session)).toContain('public class Tool');
    expect(session.getState().output?.counts).toMatchObject({ class: 1 });
    session.setText(JSON_TEXT);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    await done(session);
    expect(session.getState()).toMatchObject({ source: 'json', target: 'java' });
  });

  it('keeps a schema a schema while a brace is missing, with its fault', async () => {
    const session = start(SCHEMA);
    await done(session);
    session.setText(SCHEMA.slice(0, -1));
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    await done(session);
    expect(session.getState()).toMatchObject({ source: 'json-schema', stale: true });
    expect(session.getState().issue).toBeDefined();
    session.setText(`"title": "x"\n}`);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState().source).toBe('json-schema');
    await settle();
  });

  it('tells a schema it cannot read', async () => {
    const session = start(SCHEMA);
    session.setSource('json-schema');
    session.setText('{"type": "strng"}');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    await done(session);
    expect(session.getState().failure).toEqual({ code: 'invalid-schema', name: 'strng' });
  });

  it('goes both ways between a schema and Java, TypeScript or an example JSON', async () => {
    expect(reverseOf({ source: 'json-schema', target: 'java' })).toEqual({
      source: 'java',
      target: 'json-schema',
    });
    expect(reverseOf({ source: 'typescript', target: 'json-schema' })).toEqual({
      source: 'json-schema',
      target: 'typescript',
    });
    expect(reverseOf({ source: 'json', target: 'json-schema' })).toEqual({
      source: 'json-schema',
      target: 'json-example',
    });
    expect(reverseOf({ source: 'json-schema', target: 'json-example' })).toEqual({
      source: 'json',
      target: 'json-schema',
    });
    expect(reverseOf({ source: 'json-schema', target: 'zod' })).toBeUndefined();
    const session = start(SCHEMA);
    await done(session);
    session.applySwap(swapPlan(session.getState()) ?? { source: 'json', target: 'java', text: '' });
    expect(session.getState()).toMatchObject({ source: 'java', target: 'json-schema' });
    await vi.waitFor(() => {
      expect(firstFile(session)).toContain('"ready": {');
    });
  });
});

describe('TypeConverterSession, from a JSON Schema: review fixes', () => {
  const BARE_SCHEMA = '{"properties": {"a": {"type": "string"}}}';

  it('keeps the language of an opened .schema.json until the text changes', async () => {
    const session = start();
    await done(session);
    session.replaceText(BARE_SCHEMA, 'json-schema');
    await done(session);
    expect(session.getState()).toMatchObject({ source: 'json-schema', sourceChosen: false });
    expect(firstFile(session)).toContain('private String a;');
    session.setTarget('typescript');
    await done(session);
    expect(session.getState().source).toBe('json-schema');
    session.setText(`${BARE_SCHEMA} `);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    await done(session);
    expect(session.getState().source).toBe('json');
  });

  it('reads a data file that names its $schema as a JSON (tsconfig.json)', async () => {
    const tsconfig =
      '{"$schema": "https://json.schemastore.org/tsconfig", "compilerOptions": {"strict": true}}';
    const session = start();
    await done(session);
    session.setText(tsconfig);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    await done(session);
    expect(session.getState()).toMatchObject({ source: 'json', failure: undefined });
    expect(firstFile(session)).toContain('class CompilerOptions');
  });

  it('keeps a schema chosen by hand, even one without types', async () => {
    const session = start('{"$schema": "x", "description": "nothing"}');
    await done(session);
    session.setSource('json-schema');
    await done(session);
    expect(session.getState()).toMatchObject({
      source: 'json-schema',
      failure: { code: 'no-declaration' },
    });
  });

  it('names the root of a schema without title after the main type name', async () => {
    const session = start(BARE_SCHEMA);
    session.replaceText(BARE_SCHEMA, 'json-schema');
    await done(session);
    session.setRootName('Invoice');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    await done(session);
    expect(firstFile(session)).toContain('public class Invoice');
  });
});
