import { History } from './History';

describe('History', () => {
  it('starts on its initial state, with nothing to undo or redo', () => {
    const history = History.start('a');

    expect(history.current).toBe('a');
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
  });

  it('undoes and redoes changes', () => {
    const history = History.start('a').push('b').push('c');

    expect(history.undo().current).toBe('b');
    expect(history.undo().undo().current).toBe('a');
    expect(history.undo().redo().current).toBe('c');
  });

  it('forgets the redo branch when a new change is made', () => {
    const history = History.start('a').push('b').undo().push('c');

    expect(history.canRedo).toBe(false);
    expect(history.undo().current).toBe('a');
  });

  it('does nothing when there is nothing to undo or redo', () => {
    const history = History.start('a');

    expect(history.undo()).toBe(history);
    expect(history.redo()).toBe(history);
  });

  it('keeps at most the given number of past states', () => {
    let history = History.start(0, 3);
    for (let value = 1; value <= 5; value += 1) {
      history = history.push(value);
    }

    expect(history.undo().undo().undo().current).toBe(2);
    expect(history.undo().undo().undo().canUndo).toBe(false);
  });

  it('can start over from a new state', () => {
    expect(History.start('a').push('b').reset('z').canUndo).toBe(false);
  });
});
