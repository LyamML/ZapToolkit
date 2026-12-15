/** Usual paces, in words per minute: reading silently, and speaking aloud. */
export const READING_WPM = 230;
export const SPEAKING_WPM = 150;

/** How many seconds `words` words take at `wordsPerMinute`. */
export function secondsAt(words: number, wordsPerMinute: number): number {
  if (!(wordsPerMinute > 0)) throw new RangeError('The pace must be a positive number');
  return Math.round((words / wordsPerMinute) * 60);
}

export interface LimitStatus {
  readonly used: number;
  readonly limit: number;
  /** Negative when over the limit. */
  readonly remaining: number;
  readonly state: 'ok' | 'near' | 'over';
}

/** Share of the limit from which the bar warns. */
const NEAR = 0.9;

/** Where a count stands against a limit (a post, an SMS, a meta description…). */
export function checkLimit(used: number, limit: number): LimitStatus {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('The limit must be a positive whole number');
  }
  const state = used > limit ? 'over' : used >= limit * NEAR ? 'near' : 'ok';
  return { used, limit, remaining: limit - used, state };
}
