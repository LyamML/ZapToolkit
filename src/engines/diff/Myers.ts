/** Items the two sequences share at one stretch: `a[oldStart + k] === b[newStart + k]`. */
export interface CommonRun {
  readonly oldStart: number;
  readonly newStart: number;
  readonly length: number;
}

/**
 * Edits searched for from each end of a stretch (so up to twice as many in all) before
 * giving up on the fewest edits there. Real changes rarely need as many; a text reordered
 * from top to bottom does, and would take seconds (10 000 lines reversed: 2 s, not 0.1 s).
 */
const MAX_COST = 256;

/** The items of a sequence: line or word numbers, equal when the texts are. */
export type Sequence = ArrayLike<number>;

/**
 * The longest common subsequence of two sequences, as runs in order: everything outside
 * them is deleted from `a` or inserted into `b`. Myers' O(ND) algorithm in linear space
 * (“An O(ND) Difference Algorithm and Its Variations”, 1986, § 4b), after two shortcuts
 * that keep it fast on real texts: the common head and tail are matched at once, and items
 * found on one side only are set aside, as they can never be matched (as GNU diff does).
 */
export function commonRuns(a: Sequence, b: Sequence): CommonRun[] {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  ) {
    tail++;
  }

  const runs = new RunList();
  runs.add(0, 0, head);
  const aEnd = a.length - tail;
  const bEnd = b.length - tail;
  if (head < aEnd && head < bEnd) {
    const keptA = keptIndices(a, head, aEnd, b, head, bEnd);
    const keptB = keptIndices(b, head, bEnd, a, head, aEnd);
    const shortA = valuesAt(a, keptA);
    const shortB = valuesAt(b, keptB);
    const pairs: number[] = [];
    new MyersSearch(shortA, shortB, pairs).run(0, shortA.length, 0, shortB.length);
    for (let p = 0; p < pairs.length; p += 2) {
      runs.add(at(keptA, at(pairs, p)), at(keptB, at(pairs, p + 1)), 1);
    }
  }
  runs.add(aEnd, bEnd, tail);
  return runs.runs;
}

/** Runs built pair by pair: a pair right after the last run lengthens it. */
class RunList {
  readonly runs: { oldStart: number; newStart: number; length: number }[] = [];

  add(oldStart: number, newStart: number, length: number): void {
    if (length === 0) return;
    const last = this.runs.at(-1);
    if (
      last !== undefined &&
      last.oldStart + last.length === oldStart &&
      last.newStart + last.length === newStart
    ) {
      last.length += length;
    } else {
      this.runs.push({ oldStart, newStart, length });
    }
  }
}

/** Indices of `sequence[from, to)` whose item is somewhere in `other[otherFrom, otherTo)`. */
function keptIndices(
  sequence: Sequence,
  from: number,
  to: number,
  other: Sequence,
  otherFrom: number,
  otherTo: number,
): Int32Array {
  const present = new Set<number>();
  for (let j = otherFrom; j < otherTo; j++) present.add(at(other, j));
  const indices = new Int32Array(to - from);
  let count = 0;
  for (let i = from; i < to; i++) {
    if (present.has(at(sequence, i))) indices[count++] = i;
  }
  return indices.subarray(0, count);
}

function valuesAt(sequence: Sequence, indices: Int32Array): Int32Array {
  const values = new Int32Array(indices.length);
  for (let k = 0; k < indices.length; k++) values[k] = at(sequence, at(indices, k));
  return values;
}

/** A diagonal stretch of equal items, from `(x0, y0)` to `(x1, y1)`. */
type Snake = readonly [x0: number, y0: number, x1: number, y1: number];

/** One search: writes the matched pairs `(i, j)`, in order, into `out`. */
class MyersSearch {
  readonly #forward: Int32Array;
  readonly #backward: Int32Array;
  readonly #offset: number;

  constructor(
    private readonly a: Int32Array,
    private readonly b: Int32Array,
    private readonly out: number[],
  ) {
    const size = a.length + b.length + 3;
    this.#forward = new Int32Array(2 * size);
    this.#backward = new Int32Array(2 * size);
    this.#offset = size;
  }

  run(aLo: number, aHi: number, bLo: number, bHi: number): void {
    const { a, b, out } = this;
    while (aLo < aHi && bLo < bHi && a[aLo] === b[bLo]) {
      out.push(aLo++, bLo++);
    }
    let tail = 0;
    while (aLo < aHi && bLo < bHi && a[aHi - 1] === b[bHi - 1]) {
      aHi--;
      bHi--;
      tail++;
    }
    // Past the shortcuts, both sides hold something different, or one of them is empty.
    if (aLo < aHi && bLo < bHi) {
      const found = this.#middleSnake(aLo, aHi, bLo, bHi);
      if (found.exact || !this.#anchored(aLo, aHi, bLo, bHi)) {
        const [x0, y0, x1, y1] = found.snake;
        this.run(aLo, x0, bLo, y0);
        for (let x = x0, y = y0; x < x1; x++, y++) out.push(x, y);
        this.run(x1, aHi, y1, bHi);
      }
    }
    for (let k = 0; k < tail; k++) out.push(aHi + k, bHi + k);
  }

  /**
   * Too costly for the fewest edits: the stretch is cut at the items found once on each
   * side, in the longest order they share (as patience diff does), and each piece between
   * two of them searched on its own. False when there is no such item.
   */
  #anchored(aLo: number, aHi: number, bLo: number, bHi: number): boolean {
    const once = new Map<number, { inA: number; inB: number; at: number }>();
    for (let i = aLo; i < aHi; i++) {
      const value = at(this.a, i);
      const seen = once.get(value);
      if (seen === undefined) once.set(value, { inA: 1, inB: 0, at: i });
      else seen.inA++;
    }
    const pairs: [number, number][] = [];
    for (let j = bLo; j < bHi; j++) {
      const seen = once.get(at(this.b, j));
      if (seen !== undefined) seen.inB++;
    }
    for (let j = bLo; j < bHi; j++) {
      const seen = once.get(at(this.b, j));
      if (seen?.inA === 1 && seen.inB === 1) pairs.push([seen.at, j]);
    }
    const anchors = longestIncreasing(pairs.sort((p, q) => p[0] - q[0]));
    if (anchors.length === 0) return false;
    let [i, j] = [aLo, bLo];
    for (const [x, y] of anchors) {
      this.run(i, x, j, y);
      this.out.push(x, y);
      [i, j] = [x + 1, y + 1];
    }
    this.run(i, aHi, j, bHi);
    return true;
  }

  /**
   * The middle snake of an edit path of the least cost from `(aLo, bLo)` to `(aHi, bHi)`,
   * as absolute `[x0, y0, x1, y1]`: searched from both ends until the two meet. Past
   * `MAX_COST`, a point where to cut the stretch instead, not `exact`.
   */
  #middleSnake(
    aLo: number,
    aHi: number,
    bLo: number,
    bHi: number,
  ): { readonly snake: Snake; readonly exact: boolean } {
    const { a, b } = this;
    const forward = this.#forward;
    const backward = this.#backward;
    const offset = this.#offset;
    const n = aHi - aLo;
    const m = bHi - bLo;
    const delta = n - m;
    const odd = (delta & 1) === 1;
    const most = Math.ceil((n + m) / 2);
    forward[offset + 1] = 0;
    backward[offset + 1] = 0;
    for (let d = 0; d <= most; d++) {
      for (let k = -d; k <= d; k += 2) {
        let x =
          k === -d || (k !== d && at(forward, offset + k - 1) < at(forward, offset + k + 1))
            ? at(forward, offset + k + 1)
            : at(forward, offset + k - 1) + 1;
        let y = x - k;
        const x0 = x;
        const y0 = y;
        while (x < n && y < m && a[aLo + x] === b[bLo + y]) {
          x++;
          y++;
        }
        forward[offset + k] = x;
        const back = delta - k;
        if (odd && back >= -(d - 1) && back <= d - 1 && x + at(backward, offset + back) >= n) {
          return { snake: [aLo + x0, bLo + y0, aLo + x, bLo + y], exact: true };
        }
      }
      for (let k = -d; k <= d; k += 2) {
        let x =
          k === -d || (k !== d && at(backward, offset + k - 1) < at(backward, offset + k + 1))
            ? at(backward, offset + k + 1)
            : at(backward, offset + k - 1) + 1;
        let y = x - k;
        const x0 = x;
        const y0 = y;
        while (x < n && y < m && a[aHi - 1 - x] === b[bHi - 1 - y]) {
          x++;
          y++;
        }
        backward[offset + k] = x;
        const front = delta - k;
        if (!odd && front >= -d && front <= d && x + at(forward, offset + front) >= n) {
          return { snake: [aHi - x, bHi - y, aHi - x0, bHi - y0], exact: true };
        }
      }
      if (d === MAX_COST) return { snake: this.#furthest(aLo, bLo, n, m, d), exact: false };
    }
    /* v8 ignore next 2 -- the two searches always meet by `most`. */
    throw new Error('Myers: no middle snake');
  }

  /**
   * Too costly, and no item found once on each side to cut at: the stretch is cut where the
   * forward search went furthest, and each half searched on its own (as GNU diff does past
   * its own limit). The edits stay right, but may no longer be the fewest.
   */
  #furthest(aLo: number, bLo: number, n: number, m: number, d: number): Snake {
    let bestX = 0;
    let bestK = 0;
    for (let k = -d; k <= d; k += 2) {
      const x = at(this.#forward, this.#offset + k);
      // The search runs past the edges of the grid on some diagonals: only points inside it.
      const inside = x <= n && x - k >= 0 && x - k <= m;
      if (inside && 2 * x - k > 2 * bestX - bestK) {
        bestX = x;
        bestK = k;
      }
    }
    const x = aLo + bestX;
    const y = bLo + bestX - bestK;
    return [x, y, x, y];
  }
}

/** An item known to be there: the bounds are checked by the loops. */
function at(sequence: Sequence, index: number): number {
  return sequence[index] ?? 0;
}

/**
 * The longest run of pairs, already in order of their first item, whose second items rise
 * too: patience sorting, in O(n log n).
 */
function longestIncreasing(pairs: readonly (readonly [number, number])[]): [number, number][] {
  /** Index in `pairs` of the last pair of the best run of each length. */
  const tops: number[] = [];
  const previous = new Int32Array(pairs.length).fill(-1);
  pairs.forEach(([, y], index) => {
    let low = 0;
    let high = tops.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((pairs[at(tops, middle)]?.[1] ?? 0) < y) low = middle + 1;
      else high = middle;
    }
    if (low > 0) previous[index] = at(tops, low - 1);
    tops[low] = index;
  });
  const run: [number, number][] = [];
  for (let index = tops.at(-1) ?? -1; index >= 0; index = at(previous, index)) {
    const pair = pairs[index];
    if (pair !== undefined) run.push([pair[0], pair[1]]);
  }
  return run.reverse();
}
