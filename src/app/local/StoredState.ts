/** How a value is turned into JSON and back. `parse` gets untrusted data: it must check it. */
export interface Codec<T> {
  readonly empty: T;
  parse(data: unknown): T;
  serialize(value: T): unknown;
}

/**
 * One value kept in this browser (localStorage) under one key, that components can watch.
 * Storage may be full or blocked (private mode): the value then lasts for this visit only.
 */
export class StoredState<T> {
  private value: T;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly storage: Storage,
    private readonly key: string,
    private readonly codec: Codec<T>,
  ) {
    this.value = this.read();
  }

  /** The same value is returned until something changes (useSyncExternalStore needs it). */
  get(): T {
    return this.value;
  }

  set(value: T): void {
    this.value = value;
    try {
      this.storage.setItem(this.key, JSON.stringify(this.codec.serialize(value)));
    } catch {
      // Storage full or blocked: keep the value in memory.
    }
    this.notify();
  }

  clear(): void {
    this.value = this.codec.empty;
    try {
      this.storage.removeItem(this.key);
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

  private read(): T {
    const raw = this.storage.getItem(this.key);
    if (raw === null) {
      return this.codec.empty;
    }
    try {
      return this.codec.parse(JSON.parse(raw));
    } catch {
      return this.codec.empty;
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
