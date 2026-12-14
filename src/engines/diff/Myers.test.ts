import { timeLimit } from '../../test-timing';
import { commonRuns, type CommonRun } from './Myers';

/** Length of the longest common subsequence, by the textbook table: the independent truth. */
function lcsLength(a: readonly number[], b: readonly number[]): number {
  let previous = new Array<number>(b.length + 1).fill(0);
  for (const x of a) {
    const row = [0];
    for (let j = 0; j < b.length; j++) {
      row.push(x === b[j] ? (previous[j] ?? 0) + 1 : Math.max(previous[j + 1] ?? 0, row[j] ?? 0));
    }
    previous = row;
  }
  return previous[b.length] ?? 0;
}

/** Checks the runs are in order, apart, and really common; gives how many items they match. */
function matched(a: readonly number[], b: readonly number[], runs: readonly CommonRun[]): number {
  let oldEnd = 0;
  let newEnd = 0;
  let total = 0;
  for (const run of runs) {
    expect(run.length).toBeGreaterThan(0);
    expect(run.oldStart).toBeGreaterThanOrEqual(oldEnd);
    expect(run.newStart).toBeGreaterThanOrEqual(newEnd);
    for (let k = 0; k < run.length; k++) {
      expect(a[run.oldStart + k]).toBe(b[run.newStart + k]);
    }
    oldEnd = run.oldStart + run.length;
    newEnd = run.newStart + run.length;
    total += run.length;
  }
  expect(oldEnd).toBeLessThanOrEqual(a.length);
  expect(newEnd).toBeLessThanOrEqual(b.length);
  return total;
}

/** A small deterministic generator: the same cases on every run. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

describe('commonRuns', () => {
  it('finds nothing in common between empty or disjoint sequences', () => {
    expect(commonRuns([], [])).toEqual([]);
    expect(commonRuns([1, 2], [])).toEqual([]);
    expect(commonRuns([], [1, 2])).toEqual([]);
    expect(commonRuns([1, 2], [3, 4])).toEqual([]);
  });

  it('gives one run for equal sequences', () => {
    expect(commonRuns([1, 2, 3], [1, 2, 3])).toEqual([{ oldStart: 0, newStart: 0, length: 3 }]);
  });

  it('keeps the common head and tail around an insertion and a deletion', () => {
    expect(commonRuns([1, 2, 3, 4], [1, 2, 9, 3, 4])).toEqual([
      { oldStart: 0, newStart: 0, length: 2 },
      { oldStart: 2, newStart: 3, length: 2 },
    ]);
    expect(commonRuns([1, 2, 3, 4], [1, 4])).toEqual([
      { oldStart: 0, newStart: 0, length: 1 },
      { oldStart: 3, newStart: 1, length: 1 },
    ]);
  });

  it('finds the shortest edit of the example of Myers’ paper', () => {
    // ABCABBA → CBABAC: 5 edits, so 4 items in common.
    const a = [1, 2, 3, 1, 2, 2, 1];
    const b = [3, 2, 1, 2, 1, 3];
    expect(matched(a, b, commonRuns(a, b))).toBe(4);
  });

  it('matches as many items as the longest common subsequence, on random cases', () => {
    const next = random(7);
    for (let round = 0; round < 300; round++) {
      const alphabet = 1 + Math.floor(next() * 6);
      const a = Array.from({ length: Math.floor(next() * 40) }, () =>
        Math.floor(next() * alphabet),
      );
      const b = Array.from({ length: Math.floor(next() * 40) }, () =>
        Math.floor(next() * alphabet),
      );
      expect(matched(a, b, commonRuns(a, b)), `${a.join(',')} / ${b.join(',')}`).toBe(
        lcsLength(a, b),
      );
    }
  });
});

describe('commonRuns, at its cost limit', () => {
  it('gives up the fewest edits for a quick answer on 20 000 items reversed', () => {
    // Without the limit, the cost grows with the square of the length: over 10 s here.
    const a = Array.from({ length: 20_000 }, (_, i) => i);
    const b = [...a].reverse();
    const started = performance.now();
    const runs = commonRuns(a, b);
    expect(performance.now() - started).toBeLessThan(timeLimit(1500));
    // Still right, if not the longest: one item in common at best.
    expect(matched(a, b, runs)).toBeGreaterThanOrEqual(1);
  });

  it('finds an excerpt in a long text, its common lines (braces, blanks) no lure', () => {
    // Lines of code: a few that come back all the time, the others once.
    const next = random(5);
    const COMMON = [0, 1, 2, 3];
    const long = Array.from({ length: 3000 }, (_, i) =>
      next() < 0.4 ? (COMMON[Math.floor(next() * 4)] ?? 0) : 100 + i,
    );
    const excerpt = long.slice(1500, 1560).filter((_, i) => i % 9 !== 4);
    for (const [a, b] of [
      [excerpt, long],
      [long, excerpt],
    ]) {
      if (a === undefined || b === undefined) continue;
      expect(matched(a, b, commonRuns(a, b))).toBe(lcsLength(a, b));
    }
  });

  it('stays right past its limit when no line is found once on each side', () => {
    const next = random(11);
    for (const [short, long] of [
      [40, 3000],
      [3000, 40],
      [700, 2500],
    ] as const) {
      const a = Array.from({ length: short }, () => Math.floor(next() * 30));
      const b = Array.from({ length: long }, () => Math.floor(next() * 30));
      // Not always the longest any more: `matched` checks that the runs are right.
      expect(matched(a, b, commonRuns(a, b))).toBeGreaterThan(lcsLength(a, b) / 2);
    }
  });
});
