import { afterEach, describe, expect, it, vi } from 'vitest';

import { TextCleanWorkerError } from '../../workers/TextCleanWorkerClient';
import {
  CleanerSession,
  DEBOUNCE_MS,
  INLINE_LIMIT,
  MAX_FILE_BYTES,
  type TextCleanRemote,
} from './CleanerSession';
import { InProcessRemote } from './testRemote';

function setup(preset: 'trim-whitespace' | 'shuffle-lines' | 'sort-lines' = 'trim-whitespace') {
  const remote = new InProcessRemote();
  return { remote, session: new CleanerSession(remote, preset, 'en') };
}

const longText = (length = INLINE_LIMIT) => '  word  \n'.repeat(Math.ceil(length / 9) + 1);

describe('CleanerSession', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts empty, with the options of its preset', () => {
    const { session } = setup();
    expect(session.getState()).toMatchObject({
      text: '',
      busy: false,
      options: { trimStarts: true, trimEnds: true, collapseSpaces: false },
    });
  });

  it('cleans a short text on the spot, without the worker, and keeps the text as it is', () => {
    const { session, remote } = setup();
    session.setText('  a  \n b ');
    expect(session.getState().text).toBe('  a  \n b ');
    expect(session.getState().report.text).toBe('a\nb');
    expect(session.getState().report.steps).toEqual([
      { step: 'trim-starts', count: 2 },
      { step: 'trim-ends', count: 2 },
    ]);
    expect(remote.requests).toEqual([]);
  });

  it('cleans again when an option changes, and lets a preset start over', () => {
    const { session } = setup();
    session.setText('a   b ');
    session.setOptions({ collapseSpaces: true, trimEnds: false });
    expect(session.getState().report.text).toBe('a b ');
    session.applyPreset('remove-extra-spaces');
    expect(session.getState().options.trimStarts).toBe(false);
    expect(session.getState().report.text).toBe('a b');
  });

  it('keeps the French no-break spaces on a French page only', () => {
    const french = new CleanerSession(undefined, 'tidy', 'fr');
    expect(french.getState().options).toMatchObject({ keepFrenchSpaces: true, locale: 'fr' });
    french.applyPreset('pdf-text');
    expect(french.getState().options.keepFrenchSpaces).toBe(true);
    expect(setup().session.getState().options.keepFrenchSpaces).toBe(false);
  });

  it('sorts in the language of the page', () => {
    const session = new CleanerSession(undefined, 'sort-lines', 'en');
    session.setText('b\nä\na');
    expect(session.getState().report.text).toBe('a\nä\nb');
    session.setLocale('sv');
    expect(session.getState().report.text).toBe('a\nb\nä');
    session.setLocale('sv');
  });

  it('draws the shuffle again on request', () => {
    const { session } = setup('shuffle-lines');
    session.setText(Array.from({ length: 40 }, (_, i) => String(i)).join('\n'));
    const first = session.getState().report.text;
    session.shuffleAgain();
    expect(session.getState().report.text).not.toBe(first);
  });

  it('cleans a long text after a pause, through the worker, and only the last one', async () => {
    vi.useFakeTimers();
    const { session, remote } = setup();
    session.setText(longText());
    session.setText(`${longText()}more`);
    expect(session.getState().busy).toBe(true);
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS + 1);
    expect(remote.requests).toHaveLength(1);
    expect(session.getState().busy).toBe(false);
    expect(session.getState().report.text.startsWith('word\nword')).toBe(true);
  });

  it('says so when the worker fails or is too slow, and not when it is superseded', async () => {
    vi.useFakeTimers();
    const outcomes = [
      new TextCleanWorkerError({ code: 'timeout', kind: 'clean' }),
      new TextCleanWorkerError({ code: 'superseded' }),
      new Error('boom'),
    ];
    const remote: TextCleanRemote = {
      clean: () => Promise.reject(outcomes.shift() ?? new Error('none')),
    };
    const session = new CleanerSession(remote, 'tidy', 'en');
    for (const expected of ['timeout', undefined, 'failed'] as const) {
      session.setText(longText() + String(expected));
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS + 1);
      expect(session.getState().failure).toBe(expected);
      session.clear();
    }
  });

  it('cleans in the page when there is no worker', () => {
    const session = new CleanerSession(undefined, 'trim-whitespace', 'en');
    session.setText(longText());
    expect(session.getState().busy).toBe(false);
    expect(session.getState().report.text.startsWith('word\nword')).toBe(true);
  });

  it('reads a text file, without its byte order mark, and remembers its name', async () => {
    const { session } = setup();
    await session.loadFile(new File(['﻿ a '], 'note.txt', { type: 'text/plain' }));
    expect(session.getState()).toMatchObject({ text: ' a ', fileName: 'note.txt' });
    expect(session.getState().report.text).toBe('a');
    session.setText('typed');
    expect(session.getState().fileName).toBeUndefined();
  });

  it('refuses a file that is too big or not text', async () => {
    const { session } = setup();
    const big = new File(['x'], 'big.txt');
    Object.defineProperty(big, 'size', { value: MAX_FILE_BYTES + 1 });
    await session.loadFile(big);
    expect(session.getState().failure).toBe('too-big');
    await session.loadFile(new File(['a\u0000b'], 'bin.dat'));
    expect(session.getState().failure).toBe('not-text');
    const unreadable = new File(['x'], 'bad.txt');
    unreadable.text = () => Promise.reject(new Error('nope'));
    await session.loadFile(unreadable);
    expect(session.getState().failure).toBe('failed');
  });

  it('tells its listeners, until they leave', () => {
    const { session } = setup();
    const listener = vi.fn();
    const leave = session.subscribe(listener);
    session.setText('a');
    expect(listener).toHaveBeenCalled();
    leave();
    listener.mockClear();
    session.setText('b');
    session.setText('b');
    expect(listener).not.toHaveBeenCalled();
    session.dispose();
  });
});
