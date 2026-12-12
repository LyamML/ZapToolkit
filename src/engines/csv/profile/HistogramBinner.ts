/** Classes of equal width, from `start`: class `i` holds `[start + i·width, start + (i+1)·width)`. */
export interface Histogram {
  readonly start: number;
  readonly width: number;
  readonly counts: readonly number[];
}

export const MIN_BINS = 5;
export const MAX_BINS = 50;

/** Steps that read well: 1, 2, 2.5 and 5 times a power of ten. */
const NICE = [1, 2, 2.5, 5];

/** The nice step at or above `value`, or the next one up (`index + 1`) or down (`- 1`). */
function niceStep(value: number, shift = 0): number {
  const power = Math.floor(Math.log10(value));
  const steps: number[] = [];
  for (let p = power - 1; p <= power + 1; p += 1) {
    for (const nice of NICE) steps.push(nice * 10 ** p);
  }
  // Rounding: 0.30000000000000004 must still pick 0.5, not 0.25.
  const at = steps.findIndex((step) => step >= value * (1 - 1e-9));
  return steps[Math.min(Math.max(at + shift, 0), steps.length - 1)] ?? value;
}

function binCount(min: number, max: number, width: number): number {
  const start = Math.floor(min / width) * width;
  return Math.floor((max - start) / width + 1e-9) + 1;
}

/**
 * The histogram of a column's values (spec § 2.5): Freedman-Diaconis width, Sturges when
 * the spread is nil, rounded to a nice step, 5 to 50 classes. Integers (and dates, in days)
 * keep whole classes: never a class of 0.25 for counts.
 * @param sorted the values, in ascending order.
 */
export function histogramOf(sorted: Float64Array, integers: boolean): Histogram | undefined {
  const n = sorted.length;
  if (n === 0) return undefined;
  const min = sorted[0] ?? 0;
  const max = sorted[n - 1] ?? 0;
  if (min === max) return { start: min, width: 1, counts: [n] };
  const iqr = quantile(sorted, 0.75) - quantile(sorted, 0.25);
  const range = max - min;
  let raw = iqr > 0 ? (2 * iqr) / Math.cbrt(n) : range / (Math.ceil(Math.log2(n)) + 1);
  if (integers) raw = Math.max(1, raw);
  let width = niceStep(raw);
  if (integers) width = Math.max(1, Math.round(width));
  for (let guard = 0; guard < 40 && binCount(min, max, width) > MAX_BINS; guard += 1) {
    width = integers ? Math.max(1, Math.round(niceStep(width, 1))) : niceStep(width, 1);
  }
  for (let guard = 0; guard < 40 && binCount(min, max, width) < MIN_BINS; guard += 1) {
    const smaller = niceStep(width, -1);
    if (integers && smaller < 1) break;
    if (smaller >= width) break;
    if (binCount(min, max, smaller) > MAX_BINS) break;
    width = integers ? Math.round(smaller) : smaller;
  }
  const start = Math.floor(min / width) * width;
  const counts = new Array<number>(binCount(min, max, width)).fill(0);
  for (const value of sorted) {
    const bin = Math.min(counts.length - 1, Math.floor((value - start) / width + 1e-9));
    counts[bin] = (counts[bin] ?? 0) + 1;
  }
  return { start, width, counts };
}

/** The quantile `q` of sorted values, by linear interpolation. */
export function quantile(sorted: Float64Array, q: number): number {
  const at = (sorted.length - 1) * q;
  const low = Math.floor(at);
  const high = Math.ceil(at);
  const lowValue = sorted[low] ?? 0;
  return lowValue + ((sorted[high] ?? lowValue) - lowValue) * (at - low);
}
