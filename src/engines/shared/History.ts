const DEFAULT_DEPTH = 50;

/** Undo / redo over immutable states. Each change returns a new history. */
export class History<T> {
  private constructor(
    private readonly past: readonly T[],
    readonly current: T,
    private readonly future: readonly T[],
    private readonly depth: number,
  ) {}

  static start<T>(initial: T, depth = DEFAULT_DEPTH): History<T> {
    return new History<T>([], initial, [], depth);
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Records a new state; whatever could be redone is forgotten. */
  push(state: T): History<T> {
    const past = [...this.past, this.current].slice(-this.depth);
    return new History(past, state, [], this.depth);
  }

  undo(): History<T> {
    const previous = this.past.at(-1);
    if (!this.canUndo) {
      return this;
    }
    return new History(
      this.past.slice(0, -1),
      previous as T,
      [this.current, ...this.future],
      this.depth,
    );
  }

  redo(): History<T> {
    const [next, ...rest] = this.future;
    if (!this.canRedo) {
      return this;
    }
    return new History([...this.past, this.current], next as T, rest, this.depth);
  }

  /** Starts over from a new state, with nothing to undo. */
  reset(state: T): History<T> {
    return new History<T>([], state, [], this.depth);
  }
}
