import { DiffWorkerError } from '../../workers/DiffWorkerClient';
import { DiffSession, MAX_FILE_BYTES, TYPING_PAUSE_MS, type DiffState } from './DiffSession';
import { InProcessDiff } from './testWorker';

function session(mode: 'text' | 'json' = 'text', worker = new InProcessDiff()) {
  return { store: new DiffSession(worker, mode), worker };
}

/** Waits for the comparison of the current texts. */
function compared(store: DiffSession): Promise<NonNullable<DiffState['outcome']>> {
  return vi.waitFor(() => {
    const { outcome, pending } = store.getState();
    if (outcome === undefined || pending) throw new Error('not yet');
    return outcome;
  });
}

describe('DiffSession', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits for a text on each side, then compares them after a pause in typing', async () => {
    vi.useFakeTimers();
    const { store, worker } = session();
    store.setText('old', 'a\nb\n');
    expect(store.getState().pending).toBe(false);
    store.setText('new', 'a\nc\n');
    store.setText('new', 'a\nB\n');
    expect(store.getState().pending).toBe(true);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    expect(worker.requests).toHaveLength(1);
    const outcome = await compared(store);
    expect(outcome.mode === 'text' && outcome.diff.stats.changed).toBe(1);
    store.setText('old', '');
    expect(store.getState().outcome).toBeUndefined();
  });

  it('compares again when an option changes, and starts with words marked', async () => {
    const { store, worker } = session();
    expect(store.getState().options).toEqual({
      ignoreWhitespace: false,
      ignoreCase: false,
      granularity: 'word',
    });
    store.setText('old', 'Hello');
    store.setText('new', 'hello');
    await compared(store);
    store.setOptions({ ignoreCase: true });
    const outcome = await compared(store);
    expect(outcome.mode === 'text' && outcome.diff.identical).toBe(true);
    expect(worker.requests.at(-1)).toMatchObject({ options: { ignoreCase: true } });
  });

  it('compares two JSON documents by value, and says which one does not read', async () => {
    const { store } = session('json');
    store.setText('old', '{"a": 1, "b": 2}');
    store.setText('new', '{"b": 2, "a": 3}');
    const outcome = await compared(store);
    expect(outcome).toMatchObject({
      mode: 'json',
      diff: { status: 'done', stats: { changed: 1 } },
    });
    store.setText('new', '{"a": }');
    expect(await compared(store)).toMatchObject({ diff: { status: 'invalid', new: {} } });
    store.setMode('text');
    expect((await compared(store)).mode).toBe('text');
  });

  it('swaps the two sides, their file names with them', async () => {
    const { store } = session();
    await store.openFile('old', new File(['one\n'], 'v1.txt'));
    store.setText('new', 'two\n');
    store.swap();
    expect(store.getState()).toMatchObject({
      old: 'two\n',
      new: 'one\n',
      names: { new: 'v1.txt' },
    });
    expect(store.getState().names.old).toBeUndefined();
  });

  it('opens a text file on a side, and refuses one too large or not text', async () => {
    const { store } = session();
    await store.openFile('new', new File(['é\r\n'], 'notes.md'));
    expect(store.getState()).toMatchObject({ new: 'é\r\n', names: { new: 'notes.md' } });
    const huge = new File(['x'], 'huge.log');
    Object.defineProperty(huge, 'size', { value: MAX_FILE_BYTES + 1 });
    await store.openFile('old', huge);
    expect(store.getState().notice).toEqual({ code: 'too-large', side: 'old', name: 'huge.log' });
    await store.openFile('old', new File([new Uint8Array([0x89, 0x50, 0, 0])], 'a.png'));
    expect(store.getState().notice).toEqual({ code: 'not-text', side: 'old', name: 'a.png' });
    expect(store.getState().old).toBe('');
    // Typing clears the notice.
    store.setText('old', 'x');
    expect(store.getState().notice).toBeUndefined();
  });

  it('opens folds and more rows, until the next comparison', async () => {
    const { store } = session();
    store.setText('old', 'a\n');
    store.setText('new', 'b\n');
    await compared(store);
    store.expand(2);
    store.showMore();
    expect(store.getState().expanded.has(2)).toBe(true);
    expect(store.getState().rowLimit).toBeGreaterThan(DiffSession.ROWS_SHOWN);
    store.setText('new', 'c\n');
    await compared(store);
    expect(store.getState().expanded.size).toBe(0);
    expect(store.getState().rowLimit).toBe(DiffSession.ROWS_SHOWN);
  });

  it('loads an example for the mode, and clears both sides', async () => {
    const { store } = session('json');
    store.loadExample();
    expect(JSON.parse(store.getState().old)).toBeTypeOf('object');
    expect((await compared(store)).mode).toBe('json');
    store.clear();
    expect(store.getState()).toMatchObject({ old: '', new: '', names: {}, outcome: undefined });
  });

  it('says why a comparison failed, but not when a newer one replaced it', async () => {
    const worker = {
      request: vi
        .fn()
        .mockRejectedValueOnce(new DiffWorkerError({ code: 'superseded' }))
        .mockRejectedValueOnce(new DiffWorkerError({ code: 'timeout', kind: 'compare' })),
    };
    const store = new DiffSession(worker, 'text');
    store.setText('old', 'a');
    store.setText('new', 'b');
    await vi.waitFor(() => {
      expect(worker.request).toHaveBeenCalledTimes(1);
    });
    expect(store.getState().notice).toBeUndefined();
    store.setText('new', 'c');
    await vi.waitFor(() => {
      expect(store.getState().notice).toEqual({ code: 'timeout', kind: 'compare' });
    });
    expect(store.getState().pending).toBe(false);
  });

  it('tells its listeners, until they leave, and stops on dispose', async () => {
    const { store, worker } = session();
    const listener = vi.fn();
    const leave = store.subscribe(listener);
    store.setView('unified');
    expect(listener).toHaveBeenCalled();
    expect(store.getState().view).toBe('unified');
    leave();
    listener.mockClear();
    store.setText('old', 'a');
    store.setText('new', 'b');
    store.dispose();
    await new Promise((resolve) => setTimeout(resolve, TYPING_PAUSE_MS + 50));
    expect(listener).not.toHaveBeenCalled();
    expect(worker.requests).toHaveLength(0);
  });
});
