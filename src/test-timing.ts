/**
 * How many times longer than the time it was set for a timed test may take.
 *
 * The time limits of the tests catch slow code: a walk that turns quadratic takes ten or a
 * hundred times longer, never twice. A slow machine, or the whole suite run in parallel as
 * the pre-commit hook does, takes up to twice as long for the same code, which must not fail
 * the test. `ZAP_TIME_FACTOR` sets the margin: 3 by default, 1 for the bare limits (to measure
 * on a fast machine), more on a very slow one.
 */
export const TIME_FACTOR = timeFactor(
  // The tests run in Node; the app's types know nothing of it.
  (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env[
    'ZAP_TIME_FACTOR'
  ],
);

export function timeFactor(value: string | undefined): number {
  const factor = Number(value);
  return value !== undefined && value.trim() !== '' && Number.isFinite(factor) && factor >= 1
    ? factor
    : 3;
}

/** A time limit, in milliseconds, with the margin of this run. */
export function timeLimit(ms: number): number {
  return ms * TIME_FACTOR;
}
