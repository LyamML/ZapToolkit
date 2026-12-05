import { StoredState, type Codec } from './StoredState';

const KEY = 'zap.test';

/** A number kept as `{ "n": 3 }`; anything else reads as 0. */
const counter: Codec<number> = {
  empty: 0,
  parse: (data) =>
    typeof data === 'object' && data !== null && typeof (data as { n?: unknown }).n === 'number'
      ? (data as { n: number }).n
      : 0,
  serialize: (value) => ({ n: value }),
};

describe('StoredState', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = window.localStorage;
    storage.clear();
  });

  it('starts from the empty value when nothing is stored', () => {
    expect(new StoredState(storage, KEY, counter).get()).toBe(0);
  });

  it('reads back what was saved, through the codec', () => {
    new StoredState(storage, KEY, counter).set(3);

    expect(storage.getItem(KEY)).toBe('{"n":3}');
    expect(new StoredState(storage, KEY, counter).get()).toBe(3);
  });

  it('ignores a stored value that is not JSON', () => {
    storage.setItem(KEY, '{oops');

    expect(new StoredState(storage, KEY, counter).get()).toBe(0);
  });

  it('tells its listeners about each change, until they leave', () => {
    const state = new StoredState(storage, KEY, counter);
    const listener = vi.fn();
    const leave = state.subscribe(listener);

    state.set(1);
    leave();
    state.set(2);

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps working for this visit when the browser refuses to store', () => {
    const blocked = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
      removeItem: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
    } as unknown as Storage;
    const state = new StoredState(blocked, KEY, counter);

    state.set(5);
    expect(state.get()).toBe(5);
    state.clear();
    expect(state.get()).toBe(0);
  });

  it('clears the stored value and goes back to empty', () => {
    const state = new StoredState(storage, KEY, counter);
    state.set(4);
    const listener = vi.fn();
    state.subscribe(listener);

    state.clear();

    expect(storage.getItem(KEY)).toBeNull();
    expect(state.get()).toBe(0);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
