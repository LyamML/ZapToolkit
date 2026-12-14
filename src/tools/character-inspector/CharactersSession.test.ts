import type { CleanResult } from '../../engines/unicode/TextCleaner';
import type { TextAnalysis } from '../../engines/unicode/TextInspector';
import { CharactersWorkerError } from '../../workers/CharactersWorkerClient';
import {
  CharactersSession,
  INLINE_LIMIT,
  TABLE_PAGE,
  VISIBLE_PAGE,
  type CharactersRemote,
} from './CharactersSession';
import { InProcessRemote } from './testRemote';

function setup(mode: 'whitespace' | 'characters' = 'whitespace') {
  const remote = new InProcessRemote();
  const session = new CharactersSession(remote, mode);
  return { remote, session };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('CharactersSession', () => {
  it('starts empty, in the mode of its address', () => {
    const { session } = setup('characters');
    const state = session.getState();
    expect(state.mode).toBe('characters');
    expect(state.text).toBe('');
    expect(state.inspection.lengths.codePoints).toBe(0);
    expect(state.subject).toBe('all');
  });

  it('inspects a short text on the spot, without the worker', () => {
    const { session, remote } = setup();
    session.setText('a\u00a0b\u200b');
    const { inspection, busy } = session.getState();
    expect(inspection.lengths).toMatchObject({ graphemes: 4, codePoints: 4 });
    expect(inspection.kinds.map((entry) => entry.kind)).toEqual(['nbsp', 'zero-width-space']);
    expect(busy).toBe(false);
    expect(remote.requests).toEqual([]);
  });

  it('tells its listeners about each change', () => {
    const { session } = setup();
    const listener = vi.fn();
    const stop = session.subscribe(listener);
    session.setText('a');
    expect(listener).toHaveBeenCalled();
    listener.mockClear();
    stop();
    session.setText('ab');
    expect(listener).not.toHaveBeenCalled();
  });

  it('inspects the selection alone when there is one, the whole text again when not', () => {
    const { session } = setup();
    session.setText('abc\u00a0def');
    session.setSelection(1, 3);
    let state = session.getState();
    expect(state.subject).toBe('selection');
    expect(state.inspection.text).toBe('bc');
    session.setSelection(3, 1);
    expect(session.getState().inspection.text).toBe('bc');
    session.setSelection(2, 2);
    state = session.getState();
    expect(state.subject).toBe('all');
    expect(state.inspection.text).toBe('abc\u00a0def');
    // Typing ends a selection.
    session.setSelection(0, 2);
    session.setText('xyz');
    expect(session.getState().subject).toBe('all');
  });

  it('clamps a selection to the text', () => {
    const { session } = setup();
    session.setText('abc');
    session.setSelection(-5, 99);
    expect(session.getState().inspection.text).toBe('abc');
    expect(session.getState().subject).toBe('selection');
  });

  it('switches between the visible text and the table', () => {
    const { session } = setup();
    session.setMode('characters');
    expect(session.getState().mode).toBe('characters');
  });

  it('pages through the table and the visible text, never out of range', () => {
    const { session } = setup();
    session.setText('a'.repeat(TABLE_PAGE * 2 + 1));
    session.setTablePage(2);
    expect(session.getState().tablePage).toBe(2);
    session.setTablePage(9);
    expect(session.getState().tablePage).toBe(2);
    session.setTablePage(-1);
    expect(session.getState().tablePage).toBe(0);
    session.setText('b'.repeat(VISIBLE_PAGE + 1));
    // A new text starts over on the first page.
    expect(session.getState().tablePage).toBe(0);
    session.setVisiblePage(1);
    expect(session.getState().visiblePage).toBe(1);
    session.setVisiblePage(5);
    expect(session.getState().visiblePage).toBe(1);
    session.setText('c');
    expect(session.getState().visiblePage).toBe(0);
  });

  describe('cleaning', () => {
    it('removes the invisible characters, says how many, and puts the text back with undo', async () => {
      const { session } = setup();
      session.setText('a\u200bb\u00adc');
      await session.clean({ type: 'remove-invisible' });
      let state = session.getState();
      expect(state.text).toBe('abc');
      expect(state.cleaned).toMatchObject({
        action: { type: 'remove-invisible' },
        changed: true,
        count: 2,
      });
      expect(state.inspection.lengths.codePoints).toBe(3);
      expect(state.canUndo).toBe(true);
      session.undo();
      state = session.getState();
      expect(state.text).toBe('a\u200bb\u00adc');
      expect(state.canUndo).toBe(false);
      expect(state.cleaned).toBeUndefined();
      expect(state.inspection.lengths.codePoints).toBe(5);
    });

    it('says when there was nothing to clean, and keeps the text and its undo', async () => {
      const { session } = setup();
      session.setText('abc');
      await session.clean({ type: 'normalise', form: 'NFC' });
      const state = session.getState();
      expect(state.text).toBe('abc');
      expect(state.cleaned).toMatchObject({
        action: { type: 'normalise', form: 'NFC' },
        changed: false,
      });
      expect(state.canUndo).toBe(false);
    });

    it('cleans the whole text even when a part is selected, and drops the selection', async () => {
      const { session } = setup();
      session.setText('a\u00a0b\u00a0c');
      session.setSelection(0, 2);
      await session.clean({ type: 'plain-spaces' });
      expect(session.getState().text).toBe('a b c');
      expect(session.getState().subject).toBe('all');
    });

    it('undoes only the last cleaning, and a new text forgets it', async () => {
      const { session } = setup();
      session.setText('a\u00a0b\u200b');
      await session.clean({ type: 'plain-spaces' });
      await session.clean({ type: 'remove-invisible' });
      session.undo();
      expect(session.getState().text).toBe('a b\u200b');
      session.setText('typed');
      expect(session.getState().canUndo).toBe(false);
      session.undo();
      expect(session.getState().text).toBe('typed');
    });

    it('does nothing when the text is empty', async () => {
      const { session } = setup();
      await session.clean({ type: 'remove-invisible' });
      expect(session.getState().cleaned).toBeUndefined();
    });
  });

  it('clears the text and the report', async () => {
    const { session } = setup();
    session.setText('a\u200b');
    await session.clean({ type: 'remove-invisible' });
    session.clear();
    const state = session.getState();
    expect(state.text).toBe('');
    expect(state.cleaned).toBeUndefined();
    expect(state.canUndo).toBe(false);
  });

  describe('a big text', () => {
    const big = 'x\u00a0'.repeat(INLINE_LIMIT);

    it('goes to the worker, and shows the first answer when it comes', async () => {
      const { session, remote } = setup();
      session.setText(big);
      expect(session.getState().busy).toBe(true);
      await flush();
      const state = session.getState();
      expect(state.busy).toBe(false);
      expect(state.inspection.text).toBe(big);
      expect(state.inspection.kinds).toEqual([{ kind: 'nbsp', count: INLINE_LIMIT }]);
      expect(remote.requests.map((request) => request.type)).toEqual(['inspect']);
    });

    it('ignores an answer about a text that was replaced since', async () => {
      const pending: ((analysis: TextAnalysis) => void)[] = [];
      const stuck: CharactersRemote = {
        inspect: () => new Promise((resolve) => pending.push(resolve)),
        clean: () => Promise.reject(new CharactersWorkerError({ code: 'worker-failed' })),
      };
      const session = new CharactersSession(stuck, 'whitespace');
      session.setText(big);
      const answer = new InProcessRemote();
      const old = await answer.inspect(big);
      session.setText('short');
      pending[0]?.(old);
      await flush();
      expect(session.getState().inspection.text).toBe('short');
      expect(session.getState().busy).toBe(false);
    });

    it('says so when the worker fails or runs out of time, and keeps the text', async () => {
      const failing: CharactersRemote = {
        inspect: () =>
          Promise.reject(new CharactersWorkerError({ code: 'timeout', kind: 'inspect' })),
        clean: () => Promise.reject(new CharactersWorkerError({ code: 'worker-failed' })),
      };
      const session = new CharactersSession(failing, 'whitespace');
      session.setText(big);
      await flush();
      expect(session.getState()).toMatchObject({ busy: false, failure: 'timeout', text: big });
      await session.clean({ type: 'remove-invisible' });
      expect(session.getState().failure).toBe('failed');
      session.setText('ok');
      expect(session.getState().failure).toBeUndefined();
    });

    it('cleans through the worker, and keeps the text if it is superseded', async () => {
      const { session, remote } = setup();
      session.setText(big);
      await flush();
      await session.clean({ type: 'plain-spaces' });
      expect(session.getState().text).toBe('x '.repeat(INLINE_LIMIT));
      expect(remote.requests.map((request) => request.type)).toEqual([
        'inspect',
        'clean',
        'inspect',
      ]);
      const superseding: CharactersRemote = {
        inspect: remote.inspect.bind(remote),
        clean: (): Promise<CleanResult> =>
          Promise.reject(new CharactersWorkerError({ code: 'superseded' })),
      };
      const other = new CharactersSession(superseding, 'whitespace');
      other.setText(big);
      await flush();
      await other.clean({ type: 'plain-spaces' });
      expect(other.getState().failure).toBeUndefined();
      expect(other.getState().text).toBe(big);
    });
  });

  it('works for a big text without a worker, in the page', () => {
    const session = new CharactersSession(undefined, 'whitespace');
    session.setText('x\u00a0'.repeat(INLINE_LIMIT));
    expect(session.getState().busy).toBe(false);
    expect(session.getState().inspection.lengths.codePoints).toBe(INLINE_LIMIT * 2);
  });

  it('stops answering once the page is left', async () => {
    const { session } = setup();
    session.setText('x\u00a0'.repeat(INLINE_LIMIT));
    session.dispose();
    await flush();
    expect(session.getState().busy).toBe(true);
  });
});
