import { clipped, MAX_IDENTIFIER } from '../NameResolver';

/**
 * Type names given once each, cut at 64 characters: two names that only differ after
 * the cut are kept apart by a number.
 */
export class UniqueNames {
  private readonly taken = new Set<string>();
  /** The next number to try for each name: a name asked for again does not count up anew. */
  private readonly next = new Map<string, number>();

  give(wanted: string): string {
    const base = clipped(wanted);
    let name = base;
    let suffix = this.next.get(base) ?? 2;
    while (this.taken.has(name)) {
      const end = String(suffix);
      name = `${base.slice(0, MAX_IDENTIFIER - end.length)}${end}`;
      suffix += 1;
    }
    this.next.set(base, suffix);
    this.taken.add(name);
    return name;
  }

  has(name: string): boolean {
    return this.taken.has(name);
  }
}
