import { describe, expect, it } from 'vitest';

import { TextHistory } from './TextHistory';

describe('TextHistory', () => {
  it('undoes and redoes texts', () => {
    const history = new TextHistory('a');
    history.push('b');
    history.push('c');
    expect(history.undo()).toBe('b');
    expect(history.undo()).toBe('a');
    expect(history.canUndo).toBe(false);
    expect(history.undo()).toBe('a');
    expect(history.redo()).toBe('b');
    expect(history.canRedo).toBe(true);
  });

  it('forgets what could be redone after a new text', () => {
    const history = new TextHistory('a');
    history.push('b');
    history.undo();
    history.push('c');
    expect(history.canRedo).toBe(false);
    expect(history.redo()).toBe('c');
  });

  it('ignores a text equal to the current one', () => {
    const history = new TextHistory('a');
    history.push('a');
    expect(history.canUndo).toBe(false);
  });

  it('drops the oldest steps past its budget, never the current text', () => {
    const history = new TextHistory('aaaa', 10);
    history.push('bbbb');
    history.push('cccc');
    expect(history.undo()).toBe('bbbb');
    expect(history.canUndo).toBe(false);
    const tiny = new TextHistory('x', 1);
    tiny.push('long text');
    expect(tiny.current).toBe('long text');
    expect(tiny.canUndo).toBe(false);
  });
});
