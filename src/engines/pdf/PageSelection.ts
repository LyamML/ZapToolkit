/**
 * A set of positions in a page sequence (zero-based). Immutable.
 *
 * Positions are what the engine works with; {@link PageSelection.toLabel} turns them back
 * into the page numbers (one-based) that people read and type.
 */
export class PageSelection {
  private constructor(private readonly sorted: readonly number[]) {}

  static empty(): PageSelection {
    return new PageSelection([]);
  }

  static of(positions: Iterable<number>): PageSelection {
    const unique = new Set<number>();
    for (const position of positions) {
      if (!Number.isInteger(position) || position < 0) {
        throw new RangeError(`A position must be a whole number ≥ 0, got ${String(position)}`);
      }
      unique.add(position);
    }
    return new PageSelection([...unique].sort((a, b) => a - b));
  }

  /** Every position of a sequence of the given length. */
  static all(length: number): PageSelection {
    return PageSelection.of(Array.from({ length }, (_, index) => index));
  }

  /** Every position between two positions, both included, in either order. */
  static span(from: number, to: number): PageSelection {
    const start = Math.min(from, to);
    return PageSelection.of(Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => start + i));
  }

  get positions(): readonly number[] {
    return this.sorted;
  }

  get size(): number {
    return this.sorted.length;
  }

  get isEmpty(): boolean {
    return this.sorted.length === 0;
  }

  has(position: number): boolean {
    return this.sorted.includes(position);
  }

  toggle(position: number): PageSelection {
    return this.has(position)
      ? new PageSelection(this.sorted.filter((p) => p !== position))
      : PageSelection.of([...this.sorted, position]);
  }

  union(other: PageSelection): PageSelection {
    return PageSelection.of([...this.sorted, ...other.sorted]);
  }

  /** Page numbers, consecutive pages grouped: "1-3, 7, 9-10". */
  toLabel(): string {
    const spans: string[] = [];
    let index = 0;
    while (index < this.sorted.length) {
      const first = this.sorted[index] ?? 0;
      let last = first;
      while (this.sorted[index + 1] === last + 1) {
        last += 1;
        index += 1;
      }
      spans.push(first === last ? String(first + 1) : `${String(first + 1)}-${String(last + 1)}`);
      index += 1;
    }
    return spans.join(', ');
  }
}
