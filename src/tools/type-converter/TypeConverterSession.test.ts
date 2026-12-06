// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CodegenWorkerError } from '../../workers/CodegenWorkerClient';
import { InProcessCodegen } from './testWorker';
import {
  TYPING_PAUSE_MS,
  TypeConverterSession,
  type CodegenRequester,
} from './TypeConverterSession';

const JSON_TEXT = '{"id": 1, "name": "Zap", "owner": {"login": "lyamml"}}';

let worker: InProcessCodegen;

function start(text = JSON_TEXT, requester: CodegenRequester = worker): TypeConverterSession {
  return new TypeConverterSession(requester, { text, target: 'java' });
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
    session.selectFile(1);
    expect(session.getState().fileIndex).toBe(1);
    session.changeOptions('java', { files: 'nested' });
    await settle();
    expect(session.getState().fileIndex).toBe(0);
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
            resolve({ files: [{ name: 'x', content: body.text }], types: 1 });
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
