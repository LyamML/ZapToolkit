/** A favourite tool: its id and the last time it was added or opened. No file name, ever. */
export interface Favorite {
  readonly tool: string;
  readonly date: Date;
}

const STORAGE_KEY = 'zap.favorites';
/** Tool ids are lower-case slugs; anything else in storage is ignored. */
const TOOL_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function parse(raw: string | null): Favorite[] {
  if (raw === null) {
    return [];
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) {
    return [];
  }
  return data.flatMap((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) {
      return [];
    }
    const { tool, date } = entry as Record<string, unknown>;
    if (typeof tool !== 'string' || !TOOL_ID.test(tool) || typeof date !== 'string') {
      return [];
    }
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? [] : [{ tool, date: parsed }];
  });
}

function newestFirst(a: Favorite, b: Favorite): number {
  return b.date.getTime() - a.date.getTime();
}

/** The user's favourite tools, kept in this browser only (localStorage). */
export class FavoritesStore {
  private favorites: readonly Favorite[];
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage: Storage) {
    this.favorites = parse(storage.getItem(STORAGE_KEY)).sort(newestFirst);
  }

  static forBrowser(): FavoritesStore {
    return new FavoritesStore(window.localStorage);
  }

  /** Most recent first. The same array is returned until something changes. */
  list(): readonly Favorite[] {
    return this.favorites;
  }

  has(tool: string): boolean {
    return this.favorites.some((favorite) => favorite.tool === tool);
  }

  add(tool: string, date: Date): void {
    if (!this.has(tool)) {
      this.save([...this.favorites, { tool, date }]);
    }
  }

  /** Records that a favourite tool was just opened; other tools are left alone. */
  touch(tool: string, date: Date): void {
    if (this.has(tool)) {
      this.save(
        this.favorites.map((favorite) => (favorite.tool === tool ? { tool, date } : favorite)),
      );
    }
  }

  remove(tool: string): void {
    this.save(this.favorites.filter((favorite) => favorite.tool !== tool));
  }

  /** Forgets every favourite (Paramètres, « Tout effacer »). */
  clear(): void {
    this.favorites = [];
    try {
      this.storage.removeItem(STORAGE_KEY);
    } catch {
      // Storage blocked: nothing was saved anyway.
    }
    this.notify();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private save(favorites: Favorite[]): void {
    this.favorites = favorites.sort(newestFirst);
    const data = this.favorites.map(({ tool, date }) => ({ tool, date: date.toISOString() }));
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Storage full or blocked (private mode): the list still works for this visit.
    }
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
