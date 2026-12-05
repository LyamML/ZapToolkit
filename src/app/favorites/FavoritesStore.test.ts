import { FavoritesStore } from './FavoritesStore';

const KEY = 'zap.favorites';

function day(date: string): Date {
  return new Date(`${date}T09:00:00`);
}

describe('FavoritesStore', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = window.localStorage;
    storage.clear();
  });

  it('starts empty', () => {
    expect(new FavoritesStore(storage).list()).toEqual([]);
  });

  it('adds a tool with its date and keeps it in the browser storage', () => {
    new FavoritesStore(storage).add('qr-codes', day('2026-11-28'));

    const reloaded = new FavoritesStore(storage);
    expect(reloaded.list()).toEqual([{ tool: 'qr-codes', date: day('2026-11-28') }]);
    expect(reloaded.has('qr-codes')).toBe(true);
  });

  it('stores only the tool id and an ISO date, never anything else', () => {
    new FavoritesStore(storage).add('qr-codes', day('2026-11-28'));

    expect(JSON.parse(storage.getItem(KEY) ?? '')).toEqual([
      { tool: 'qr-codes', date: day('2026-11-28').toISOString() },
    ]);
  });

  it('forgets every favourite on clear', () => {
    const store = new FavoritesStore(storage);
    store.add('qr-codes', day('2026-11-28'));
    const listener = vi.fn();
    store.subscribe(listener);

    store.clear();

    expect(store.list()).toEqual([]);
    expect(storage.getItem(KEY)).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('lists the most recent first', () => {
    const store = new FavoritesStore(storage);
    store.add('a', day('2026-11-25'));
    store.add('b', day('2026-12-03'));
    store.add('c', day('2026-11-28'));

    expect(store.list().map((favorite) => favorite.tool)).toEqual(['b', 'c', 'a']);
  });

  it('does not add the same tool twice', () => {
    const store = new FavoritesStore(storage);
    store.add('a', day('2026-11-25'));
    store.add('a', day('2026-11-26'));

    expect(store.list()).toHaveLength(1);
  });

  it('moves a favorite up when its tool is opened, and ignores other tools', () => {
    const store = new FavoritesStore(storage);
    store.add('a', day('2026-11-25'));
    store.touch('a', day('2026-12-04'));
    store.touch('not-a-favorite', day('2026-12-04'));

    expect(store.list()).toEqual([{ tool: 'a', date: day('2026-12-04') }]);
  });

  it('removes a tool', () => {
    const store = new FavoritesStore(storage);
    store.add('a', day('2026-11-25'));
    store.remove('a');

    expect(store.has('a')).toBe(false);
    expect(new FavoritesStore(storage).list()).toEqual([]);
  });

  it('tells its listeners about every change, until they unsubscribe', () => {
    const store = new FavoritesStore(storage);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.add('a', day('2026-11-25'));
    unsubscribe();
    store.remove('a');

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('returns the same list until something changes', () => {
    const store = new FavoritesStore(storage);

    expect(store.list()).toBe(store.list());
  });

  describe('with damaged or hostile storage content', () => {
    it.each([
      ['not JSON', '{oops'],
      ['not a list', '{"tool":"a"}'],
    ])('starts empty when the content is %s', (_label, content) => {
      storage.setItem(KEY, content);

      expect(new FavoritesStore(storage).list()).toEqual([]);
    });

    it('drops entries that are not a tool id with a valid date', () => {
      storage.setItem(
        KEY,
        JSON.stringify([
          { tool: 'ok', date: day('2026-11-25').toISOString() },
          { tool: 'bad date', date: 'yesterday' },
          { tool: '<img src=x>', date: day('2026-11-25').toISOString() },
          { tool: 42, date: day('2026-11-25').toISOString() },
          null,
        ]),
      );

      expect(new FavoritesStore(storage).list().map((favorite) => favorite.tool)).toEqual(['ok']);
    });

    it('keeps working when the browser refuses to store anything', () => {
      const full = {
        getItem: () => null,
        setItem: () => {
          throw new DOMException('quota', 'QuotaExceededError');
        },
      } as unknown as Storage;
      const store = new FavoritesStore(full);

      store.add('a', day('2026-11-25'));

      expect(store.has('a')).toBe(true);
    });
  });
});
