import type { Range, TestOptions } from './Range';
import { Version, type VersionProblem } from './Version';

export type ListEntry =
  | { readonly ok: true; readonly text: string; readonly version: Version }
  | { readonly ok: false; readonly text: string; readonly problem: VersionProblem };

export type ValidEntry = Extract<ListEntry, { ok: true }>;

export type SortDirection = 'asc' | 'desc';

export interface RangeCheck {
  /** Every entry of the list, in its order, with whether the range allows it. */
  readonly entries: readonly { readonly entry: ListEntry; readonly satisfied: boolean }[];
  /** The highest version the range allows. */
  readonly max: ValidEntry | undefined;
  readonly count: number;
}

/** What a list is cut into: whitespace, commas and semicolons. */
const SEPARATORS = /[\s,;]+/;
/** The quotes and brackets of `["1.0.0", '1.1.0']`. */
const WRAPPING = /^[[\]'"`]+|[[\]'"`]+$/g;

/** A pasted list of versions, each read, kept as it was written, and ready to sort or check. */
export class VersionList {
  private constructor(readonly entries: readonly ListEntry[]) {}

  static read(text: string): VersionList {
    const entries = text
      .split(SEPARATORS)
      .map((token) => token.replace(WRAPPING, ''))
      .filter((token) => token !== '')
      .map((token): ListEntry => {
        const parsed = Version.parseLoose(token);
        return parsed.ok
          ? { ok: true, text: token, version: parsed.value }
          : { ok: false, text: token, problem: parsed.problem };
      });
    return new VersionList(entries);
  }

  get valid(): readonly ValidEntry[] {
    return this.entries.filter((entry): entry is ValidEntry => entry.ok);
  }

  get invalid(): readonly ListEntry[] {
    return this.entries.filter((entry) => !entry.ok);
  }

  /** The valid versions by precedence; those that tie keep the order they came in. */
  sorted(direction: SortDirection): readonly ValidEntry[] {
    const sign = direction === 'asc' ? 1 : -1;
    // `sort` is stable, and the order of ties is the same in both directions.
    return [...this.valid].sort((a, b) => sign * a.version.compare(b.version));
  }

  get lowest(): ValidEntry | undefined {
    return this.sorted('asc')[0];
  }

  get highest(): ValidEntry | undefined {
    return this.sorted('desc')[0];
  }

  check(range: Range, options: TestOptions = {}): RangeCheck {
    const entries = this.entries.map((entry) => ({
      entry,
      satisfied: entry.ok && range.test(entry.version, options),
    }));
    const allowed = entries.flatMap((item) =>
      item.satisfied && item.entry.ok ? [item.entry] : [],
    );
    const best = range.maxSatisfying(
      allowed.map((entry) => entry.version),
      options,
    );
    return {
      entries,
      max: allowed.find((entry) => entry.version === best),
      count: allowed.length,
    };
  }
}
