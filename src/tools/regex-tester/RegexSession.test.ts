import { runRegex, type RunResult } from '../../engines/regex/RegexRunner';
import type { RegexRunBody } from '../../workers/regexProtocol';
import { RegexWorkerError } from '../../workers/RegexWorkerClient';
import {
  RegexSession,
  TYPING_PAUSE_MS,
  listItems,
  type RegexRunner,
  type RegexState,
} from './RegexSession';

/** Runs the pattern in this thread, as the worker would; counts the runs. */
class InlineRunner implements RegexRunner {
  readonly bodies: RegexRunBody[] = [];
  fail: RegexWorkerError | undefined;

  run(body: RegexRunBody): Promise<RunResult> {
    this.bodies.push(body);
    if (this.fail !== undefined) return Promise.reject(this.fail);
    return Promise.resolve(runRegex(body));
  }
}

function session(start: Partial<ConstructorParameters<typeof RegexSession>[1]> = {}) {
  const runner = new InlineRunner();
  const store = new RegexSession(runner, { view: 'matches', panel: undefined, ...start });
  return { store, runner };
}

/** Waits for the session to show the result of its last run. */
function settled(store: RegexSession): Promise<RegexState> {
  return vi.waitFor(() => {
    const state = store.getState();
    if (state.pending) throw new Error('pending');
    return state;
  });
}

const texts = (state: RegexState): string[] => state.result?.matches.map((m) => m.text) ?? [];

describe('RegexSession', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens on an example, run once the page asks for it', async () => {
    const { store, runner } = session();
    expect(store.getState().source).not.toBe('');
    expect(runner.bodies).toHaveLength(0);
    store.start();
    store.start();
    const state = await settled(store);
    expect(runner.bodies).toHaveLength(1);
    expect(state.result?.matches.length).toBeGreaterThan(1);
    expect(state.groups.map((group) => group.name)).toEqual(['year', 'month', 'day']);
    expect(state.tokens.length).toBeGreaterThan(0);
    expect(state.result?.replaced).toContain('/');
  });

  it('runs again after a pause in typing, once', async () => {
    vi.useFakeTimers();
    const { store, runner } = session();
    store.start();
    await vi.advanceTimersByTimeAsync(0);
    store.setSource('b');
    store.setText('abc');
    store.setText('abcb');
    expect(store.getState().pending).toBe(true);
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS - 1);
    expect(runner.bodies).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(runner.bodies).toHaveLength(2);
    expect(texts(await settled(store))).toEqual(['b', 'b']);
  });

  it('says what is wrong with an invalid pattern, and runs nothing', async () => {
    vi.useFakeTimers();
    const { store, runner } = session();
    store.start();
    await vi.advanceTimersByTimeAsync(0);
    store.setSource('(a');
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    const state = store.getState();
    expect(state.problem?.code).toBe('unterminated-group');
    expect(state.result).toBeUndefined();
    expect(state.tokens).toEqual([]);
    expect(state.pending).toBe(false);
    expect(runner.bodies).toHaveLength(1);
  });

  it('shows nothing for an empty pattern', () => {
    const { store } = session();
    store.start();
    store.setSource('');
    expect(store.getState()).toMatchObject({
      result: undefined,
      problem: undefined,
      pending: false,
    });
  });

  it('runs at once when a flag changes; u and v replace each other', async () => {
    const { store, runner } = session();
    store.setSource('a');
    store.setText('aA');
    store.toggleFlag('i');
    expect(store.getState().flags).toBe('gi');
    expect(texts(await settled(store))).toEqual(['a', 'A']);
    store.toggleFlag('u');
    store.toggleFlag('v');
    expect(store.getState().flags).toBe('giv');
    expect(runner.bodies.at(-1)?.flags).toBe('giv');
  });

  it('says a run went past the time limit, and forgets it at the next change', async () => {
    const { store, runner } = session();
    runner.fail = new RegexWorkerError({ code: 'timeout', limitMs: 2000 });
    store.start();
    const state = await settled(store);
    expect(state.failure).toEqual({ code: 'timeout', limitMs: 2000 });
    expect(state.result).toBeUndefined();
    runner.fail = undefined;
    store.toggleFlag('i');
    expect(store.getState().failure).toBeUndefined();
    expect((await settled(store)).result).toBeDefined();
  });

  it('keeps the last result while a newer run is superseded, and drops older answers', async () => {
    const { store, runner } = session();
    store.start();
    const first = await settled(store);
    runner.fail = new RegexWorkerError({ code: 'superseded' });
    store.toggleFlag('i');
    await Promise.resolve();
    expect(store.getState().result).toBe(first.result);
    expect(store.getState().failure).toBeUndefined();
  });

  it('loads a pattern of the library with its sample, unless a text of yours is there', async () => {
    const { store } = session({ panel: 'library' });
    store.loadPattern('iso-date');
    let state = await settled(store);
    expect(state.source).toContain('\\d{4}');
    expect(state.text).toContain('2024-02-29');
    expect(texts(state)).toEqual(['2024-02-29', '2025-12-31']);
    expect(state.panel).toBeUndefined();
    store.setText('Due 2026-03-01');
    store.loadPattern('uuid');
    state = await settled(store);
    expect(state.flags).toBe('gi');
    expect(state.text).toBe('Due 2026-03-01');
  });

  it('turns a text into a pattern that finds it', async () => {
    const { store } = session({ panel: 'escape' });
    store.setEscapeText('1+1=2?');
    expect(store.getState().escaped).toBe('1\\+1=2\\?');
    store.setText('Is 1+1=2? Yes.');
    store.useEscaped();
    const state = await settled(store);
    expect(state.source).toBe('1\\+1=2\\?');
    expect(state.panel).toBeUndefined();
    expect(texts(state)).toEqual(['1+1=2?']);
  });

  it('switches the view of the results and the panel', () => {
    const { store } = session();
    store.setView('split');
    store.togglePanel('library');
    expect(store.getState()).toMatchObject({ view: 'split', panel: 'library' });
    store.togglePanel('escape');
    expect(store.getState().panel).toBe('escape');
    store.togglePanel('escape');
    expect(store.getState().panel).toBeUndefined();
  });

  it('clears the pattern, the text and the replacement, and keeps the flags', () => {
    const { store } = session();
    store.toggleFlag('m');
    store.clear();
    expect(store.getState()).toMatchObject({
      source: '',
      text: '',
      replacement: '',
      flags: 'gm',
      result: undefined,
    });
  });

  it('gives the pattern as a literal to paste in code, slashes escaped', () => {
    const { store } = session();
    store.setSource('a/b');
    expect(store.getState().literal).toBe('/a\\/b/g');
    store.setSource('(');
    expect(store.getState().literal).toBeUndefined();
  });

  it('lists the matches, or one group of them, with or without duplicates', async () => {
    const { store } = session({ view: 'list' });
    store.setSource('(\\w)(\\d)?');
    store.setText('a1 b a2 a1');
    store.start();
    const { result } = await settled(store);
    if (result === undefined) throw new Error('No result');
    expect(listItems(result, 0, false)).toEqual(['a1', 'b', 'a2', 'a1']);
    expect(listItems(result, 1, true)).toEqual(['a', 'b']);
    // A group a match did not go through gives no line.
    expect(listItems(result, 2, false)).toEqual(['1', '2', '1']);
    store.setListGroup(2);
    store.setListUnique(true);
    expect(store.getState()).toMatchObject({ listGroup: 2, listUnique: true });
    // Another pattern, other groups: the list goes back to the whole match.
    store.setSource('\\d');
    expect(store.getState().listGroup).toBe(0);
  });

  it('forgets the example replacement when a pattern of the library comes', () => {
    const { store } = session();
    store.loadPattern('email');
    expect(store.getState().replacement).toBe('');
  });

  it('stops waiting when the page closes', async () => {
    vi.useFakeTimers();
    const { store, runner } = session();
    store.setText('x');
    store.dispose();
    await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS * 2);
    expect(runner.bodies).toHaveLength(0);
  });
});
