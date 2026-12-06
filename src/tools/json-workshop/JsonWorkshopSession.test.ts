// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JsonWorkerError } from '../../workers/JsonWorkerClient';
import {
  JsonWorkshopSession,
  TYPING_PAUSE_MS,
  type JsonRequester,
  type SessionStart,
} from './JsonWorkshopSession';
import { InProcessWorker } from './testWorker';

const START: SessionStart = {
  text: '{"b": 1, "a": {"c": true}}',
  tab: 'text',
  schemaText: '{"type": "object", "required": ["a"], "properties": {"a": {"type": "object"}}}',
  words: { text: 'text', email: 'name@example.com' },
};

let worker: InProcessWorker;

function start(change: Partial<SessionStart> = {}): JsonWorkshopSession {
  return new JsonWorkshopSession(worker, { ...START, ...change });
}

/** Lets the worker's promises settle. */
async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  worker = new InProcessWorker();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('JsonWorkshopSession', () => {
  it('analyses the text it starts with', async () => {
    const session = start();
    expect(session.getState().doc.status).toBe('pending');
    await settle();
    expect(session.getState().doc).toMatchObject({ status: 'valid', bytes: 26 });
    expect(session.getState().valid?.text).toBe(START.text);
  });

  it('checks typing after a pause, once', async () => {
    const session = start();
    await settle();
    session.setText('{');
    session.setText('{"');
    session.setText('{"a"');
    expect(session.getState().text).toBe('{"a"');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS - 1);
    expect(worker.count('analyze')).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(worker.count('analyze')).toBe(2);
    expect(session.getState().doc).toMatchObject({
      status: 'invalid',
      issue: { line: 1 },
    });
  });

  it('keeps the last valid document while the text is broken (E1)', async () => {
    const session = start();
    await settle();
    session.setText('{"a": }');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState().doc.status).toBe('invalid');
    expect(session.getState().valid?.text).toBe(START.text);
  });

  it('says whether a broken text can be repaired, and repairs it as one step (E2, A5)', async () => {
    const session = start({ text: "{'a': 1,}" });
    await settle();
    expect(session.getState().doc).toMatchObject({ status: 'invalid', repairable: true });
    await session.rewrite('repair');
    await settle();
    expect(session.getState().text).toBe('{"a": 1}');
    expect(session.getState().repaired?.map((change) => change.kind)).toEqual([
      'single-quotes',
      'trailing-comma',
    ]);
    expect(session.getState().doc.status).toBe('valid');
    session.undo();
    expect(session.getState().text).toBe("{'a': 1,}");
    expect(session.getState().repaired).toBeUndefined();
  });

  it('formats with the settings, then undoes and redoes it', async () => {
    const session = start();
    await settle();
    session.changeSettings({ indent: 4, sortKeys: true });
    await session.rewrite('format');
    expect(session.getState().text).toBe('{\n    "a": {\n        "c": true\n    },\n    "b": 1\n}');
    expect(session.getState().canUndo).toBe(true);
    session.undo();
    expect(session.getState().text).toBe(START.text);
    expect(session.getState().canRedo).toBe(true);
    session.redo();
    expect(session.getState().text).toContain('    "a"');
  });

  it('makes typing that waits for its pause an undo step before a rewrite', async () => {
    const session = start();
    await settle();
    session.setText('{"z": 1}');
    await session.rewrite('minify');
    expect(session.getState().text).toBe('{"z":1}');
    session.undo();
    expect(session.getState().text).toBe('{"z": 1}');
    session.undo();
    expect(session.getState().text).toBe(START.text);
  });

  it('formats a text fixed less than a pause ago (U9)', async () => {
    const session = start({ text: '{"a' });
    await settle();
    session.setText('{"a": 1}');
    expect(session.getState().doc.status).toBe('invalid');
    await session.rewrite('format');
    expect(session.getState().text).toBe(['{', '  "a": 1', '}'].join('\n'));
  });

  it('forgets the old fault as soon as the typing pause ends', async () => {
    const session = start({ text: '{"a' });
    await settle();
    expect(session.getState().doc.issue).toBeDefined();
    session.setText('{"a": }');
    vi.advanceTimersByTime(TYPING_PAUSE_MS);
    expect(session.getState().doc).toMatchObject({ status: 'pending' });
    expect(session.getState().doc.issue).toBeUndefined();
    await settle();
    expect(session.getState().doc.status).toBe('invalid');
  });

  it('counts the lines at analysis, in the worker', async () => {
    const session = start({ text: ['{', '"a": 1', '}'].join('\n') });
    await settle();
    expect(session.getState().doc.lineCount).toBe(3);
    // While the next text waits for its analysis, the margin keeps the last count.
    session.setText('{}');
    vi.advanceTimersByTime(TYPING_PAUSE_MS);
    expect(session.getState().doc).toMatchObject({ status: 'pending', lineCount: 3 });
    await settle();
    expect(session.getState().doc.lineCount).toBe(1);
  });

  it('gets the tree only for the Tree tab, once per document (U4)', async () => {
    const session = start();
    await settle();
    expect(worker.count('tree')).toBe(0);
    expect(session.getState().tree.result).toBeUndefined();
    session.setTab('tree');
    await settle();
    expect(session.getState().tree.result?.root.kind).toBe('object');
    session.setTab('text');
    session.setTab('tree');
    await settle();
    expect(worker.count('tree')).toBe(1);
  });

  it('shows the first table, a chosen one, and goes back to the first (A12)', async () => {
    const text = '{"lines": [{"a": 1}], "payments": [{"b": 2}, {"b": 3}]}';
    const session = start({ text, tab: 'table' });
    await settle();
    expect(session.getState().table.result).toMatchObject({
      table: { location: ['lines'] },
      first: true,
    });
    session.showTable(['payments']);
    await settle();
    expect(session.getState().tab).toBe('table');
    expect(session.getState().table.result).toMatchObject({
      table: { location: ['payments'], total: 2 },
      first: false,
    });
    session.showTable(undefined);
    await settle();
    expect(session.getState().table.result).toMatchObject({ table: { location: ['lines'] } });
  });

  it('forgets a chosen table that is no longer there, without an error', async () => {
    const session = start({ text: '{"lines": [{"a": 1}], "payments": [{"b": 2}]}' });
    await settle();
    session.showTable(['payments']);
    await settle();
    session.replaceText('{"lines": [{"a": 1}], "payments": 3}');
    await settle();
    expect(session.getState().tableLocation).toBeUndefined();
    expect(session.getState().table).toMatchObject({
      result: { table: { location: ['lines'] }, first: true },
    });
    expect(session.getState().table.failure).toBeUndefined();
  });

  it('drops the results of an older document (U8)', async () => {
    const session = start({ tab: 'typescript' });
    await settle();
    expect(session.getState().typescript.result).toBeDefined();
    session.setTab('text');
    session.replaceText('{"x": 1}');
    await settle();
    expect(session.getState().typescript.result).toBeUndefined();
  });

  it('does not rewrite a broken text, except to unescape or repair it', async () => {
    const session = start({ text: '{"a' });
    await settle();
    await session.rewrite('format');
    expect(worker.count('transform')).toBe(0);
    await session.rewrite('unescape');
    expect(worker.count('transform')).toBe(1);
    expect(session.getState().notice).toEqual({ code: 'not-escaped' });
  });

  it('shows why a rewrite failed, and forgets it at the next edit (E7)', async () => {
    const session = start({ text: '{"a.__proto__.b": 1}' });
    await settle();
    await session.rewrite('unflatten');
    expect(session.getState().notice).toEqual({ code: 'forbidden-key', key: 'a.__proto__.b' });
    expect(session.getState().text).toBe('{"a.__proto__.b": 1}');
    session.setText('{}');
    expect(session.getState().notice).toBeUndefined();
  });

  it('replaces the text with a file, as one step, and keeps its name', async () => {
    const session = start();
    await settle();
    session.replaceText('[1, 2]', 'numbers.json');
    await settle();
    expect(session.getState()).toMatchObject({ text: '[1, 2]', fileName: 'numbers.json' });
    expect(session.getState().doc.status).toBe('valid');
    session.undo();
    expect(session.getState().text).toBe(START.text);
  });

  it('says when the text is empty (E3)', async () => {
    const session = start({ text: '  ' });
    await settle();
    expect(session.getState().doc.status).toBe('empty');
  });

  it('marks a text that cannot be analysed (E4)', async () => {
    const big = `"${'a'.repeat(10 * 1024 * 1024)}"`;
    const session = start({ text: big });
    await settle();
    expect(session.getState().doc).toMatchObject({
      status: 'failed',
      failure: { code: 'too-large' },
    });
  });

  it('computes only the tab on screen, once per change', async () => {
    const session = start();
    await settle();
    expect(worker.count('typescript')).toBe(0);
    session.setTab('typescript');
    await settle();
    expect(session.getState().typescript.result).toMatchObject({ count: 2 });
    session.setTab('text');
    session.setTab('typescript');
    await settle();
    expect(worker.count('typescript')).toBe(1);
    session.changeSettings({
      typescript: { declaration: 'type', readonly: true, exported: false },
    });
    await settle();
    expect(session.getState().typescript.result?.code).toContain('type Root = {');
    expect(worker.count('typescript')).toBe(2);
  });

  it('runs a query after a pause in its typing', async () => {
    const session = start({ tab: 'query' });
    await settle();
    expect(session.getState().query.result).toMatchObject({ count: 1 });
    session.setQuery('$.a.c');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState().query).toMatchObject({
      expression: '$.a.c',
      result: { text: '[\n  true\n]', count: 1 },
    });
    session.changeSettings({ queryOutput: 'paths' });
    await settle();
    expect(session.getState().query.result?.text).toContain("$['a']['c']");
  });

  it('shows a query error and computes again once fixed (E11)', async () => {
    const session = start({ tab: 'query' });
    await settle();
    session.setQuery('$[');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState().query.failure).toMatchObject({ code: 'query-syntax' });
    session.setQuery('$.b');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState().query).toMatchObject({ result: { count: 1 } });
    expect(session.getState().query.failure).toBeUndefined();
  });

  it('creates a schema, checks the document, and makes an example', async () => {
    const session = start({ tab: 'schema' });
    await settle();
    expect(session.getState().schemaOut.result?.code).toContain('"required"');
    session.changeSettings({ schemaMode: 'validate' });
    await settle();
    expect(session.getState().validation.result?.report.valid).toBe(true);
    session.setSchemaText('{"type": "array"}');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState().validation.result?.report).toMatchObject({
      valid: false,
      issues: [{ keyword: 'type' }],
    });
    session.setSchemaText(
      '{"type": "object", "required": ["n"], "properties": {"n": {"type": "string", "format": "email"}}}',
    );
    session.changeSettings({ schemaMode: 'example' });
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(session.getState().sample.result?.text).toBe('{\n  "n": "name@example.com"\n}');
    session.setWords({ text: 'texte', email: 'nom@example.com' });
    await settle();
    expect(session.getState().sample.result?.text).toContain('nom@example.com');
  });

  it('tells a broken schema apart from a broken document (E14)', async () => {
    const session = start({ tab: 'schema', settings: { schemaMode: 'validate' }, schemaText: '{' });
    await settle();
    expect(session.getState().validation.failure).toMatchObject({
      code: 'invalid-json',
      which: 'schema',
    });
  });

  it('stops working once disposed', async () => {
    const session = start();
    session.dispose();
    await settle();
    expect(session.getState().doc.status).toBe('pending');
    session.setText('[]');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(worker.count('analyze')).toBe(1);
  });

  it('turns an unknown error into a plain failure', async () => {
    const broken: JsonRequester = { request: () => Promise.reject(new Error('boom')) };
    const session = new JsonWorkshopSession(broken, START);
    await settle();
    expect(session.getState().doc).toMatchObject({
      status: 'failed',
      failure: { code: 'worker-failed' },
    });
  });

  it('ignores a request replaced by a newer one', async () => {
    const replaced: JsonRequester = {
      request: () => Promise.reject(new JsonWorkerError({ code: 'superseded' })),
    };
    const session = new JsonWorkshopSession(replaced, START);
    await settle();
    expect(session.getState().doc.status).toBe('pending');
  });

  it('tells its listeners, until they leave', async () => {
    const session = start();
    const listener = vi.fn();
    const leave = session.subscribe(listener);
    await settle();
    expect(listener).toHaveBeenCalled();
    leave();
    listener.mockClear();
    session.setText('[]');
    expect(listener).not.toHaveBeenCalled();
  });
});
