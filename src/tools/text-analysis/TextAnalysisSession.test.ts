import { afterEach, describe, expect, it, vi } from 'vitest';

import { TextStatsWorkerError } from '../../workers/TextStatsWorkerClient';
import {
  DEBOUNCE_MS,
  INLINE_LIMIT,
  MAX_FILE_BYTES,
  TextAnalysisSession,
  type TextAnalysisRemote,
} from './TextAnalysisSession';
import { InProcessRemote } from './testRemote';

function setup(focus: 'overview' | 'counts' = 'overview') {
  const remote = new InProcessRemote();
  return { remote, session: new TextAnalysisSession(remote, focus) };
}

const longText = (words = INLINE_LIMIT) => 'word '.repeat(Math.ceil(words / 5) + 1);

describe('TextAnalysisSession', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts empty, on the focus of its address', () => {
    const { session } = setup('counts');
    expect(session.getState()).toMatchObject({ focus: 'counts', text: '', busy: false });
    expect(session.getState().analysis.counts.words).toBe(0);
  });

  it('reads a short text on the spot, without the worker', () => {
    const { session, remote } = setup();
    session.setText('one two three');
    expect(session.getState().analysis.counts.words).toBe(3);
    expect(remote.requests).toEqual([]);
  });

  it('reads a long text after a pause, through the worker, and only the last one', async () => {
    vi.useFakeTimers();
    const { session, remote } = setup();
    session.setText(longText());
    session.setText(`${longText()}more`);
    expect(session.getState().busy).toBe(true);
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS + 1);
    expect(remote.requests).toHaveLength(1);
    expect(session.getState().busy).toBe(false);
    expect(session.getState().analysis.counts.words).toBeGreaterThan(INLINE_LIMIT / 5);
  });

  it('reads again in the language of the page', () => {
    const { session } = setup();
    session.setText("l'été");
    session.setLanguage('fr');
    expect(session.getState().analysis.frequent[0]?.word).toBe('été');
  });

  it('says so when the worker fails or is too slow, and not when it is superseded', async () => {
    vi.useFakeTimers();
    const outcomes = [
      new TextStatsWorkerError({ code: 'timeout', kind: 'analyse' }),
      new TextStatsWorkerError({ code: 'superseded' }),
      new Error('boom'),
    ];
    const remote: TextAnalysisRemote = {
      analyse: () => Promise.reject(outcomes.shift() ?? new Error('none')),
    };
    const session = new TextAnalysisSession(remote, 'overview');
    for (const expected of ['timeout', undefined, 'failed'] as const) {
      session.setText(longText() + String(Math.random()));
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS + 1);
      expect(session.getState().failure).toBe(expected === undefined ? undefined : expected);
      session.clear();
    }
  });

  it('follows the character count with the limit bar, which is a post of 280 at first', () => {
    const { session } = setup();
    session.setText('a'.repeat(300));
    expect(session.getState().limit).toMatchObject({ limit: 280, state: 'over', remaining: -20 });
    session.setLimitChoice('sms');
    expect(session.getState().limit.limit).toBe(160);
    session.setLimitChoice('custom');
    session.setCustomLimit(500);
    expect(session.getState().limit).toMatchObject({ limit: 500, state: 'ok' });
  });

  it('keeps the custom limit and the paces in a sensible range', () => {
    const { session } = setup();
    session.setCustomLimit(0);
    expect(session.getState().customLimit).toBe(1);
    session.setCustomLimit(Number.NaN);
    expect(session.getState().customLimit).toBe(1);
    session.setReadingWpm(5);
    expect(session.getState().readingWpm).toBe(50);
    session.setSpeakingWpm(99999);
    expect(session.getState().speakingWpm).toBe(1000);
    session.setReadingWpm(Number.NaN);
    expect(session.getState().readingWpm).toBe(50);
  });

  it('can leave the common words out of the lists', () => {
    const { session } = setup();
    expect(session.getState().ignoreStopWords).toBe(true);
    session.setIgnoreStopWords(false);
    expect(session.getState().ignoreStopWords).toBe(false);
  });

  it('reads a text file, without its byte order mark, and remembers its name', async () => {
    const { session } = setup();
    await session.loadFile(new File(['\ufeffhello there'], 'note.txt', { type: 'text/plain' }));
    expect(session.getState()).toMatchObject({ text: 'hello there', fileName: 'note.txt' });
    expect(session.getState().analysis.counts.words).toBe(2);
    session.setText('typed');
    expect(session.getState().fileName).toBeUndefined();
  });

  it('refuses a file that is too big, or that is not a text', async () => {
    const { session } = setup();
    const big = new File(['x'], 'big.txt');
    Object.defineProperty(big, 'size', { value: MAX_FILE_BYTES + 1 });
    await session.loadFile(big);
    expect(session.getState().failure).toBe('too-big');
    await session.loadFile(new File([new Uint8Array([0x89, 0x50, 0, 0x47])], 'pic.png'));
    expect(session.getState().failure).toBe('not-text');
    expect(session.getState().text).toBe('');
  });

  it('says so when a file cannot be read', async () => {
    const { session } = setup();
    const file = new File(['x'], 'a.txt');
    vi.spyOn(file, 'text').mockRejectedValue(new Error('denied'));
    await session.loadFile(file);
    expect(session.getState().failure).toBe('failed');
  });

  it('stops answering once disposed', async () => {
    vi.useFakeTimers();
    const { session, remote } = setup();
    session.setText(longText());
    session.dispose();
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS + 1);
    expect(remote.requests).toEqual([]);
  });

  it('tells its listeners, until they leave', () => {
    const { session } = setup();
    const listener = vi.fn();
    const leave = session.subscribe(listener);
    session.setFocus('time');
    expect(listener).toHaveBeenCalled();
    leave();
    listener.mockClear();
    session.setFocus('limits');
    expect(listener).not.toHaveBeenCalled();
  });
});
