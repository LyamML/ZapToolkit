import { isStopWord } from './StopWords';
import type { TextLanguage } from './Language';
import type { WordToken } from './WordTokens';

export interface WordCount {
  readonly word: string;
  readonly count: number;
}

/** How many words the lists keep. */
export const FREQUENCY_LIMIT = 50;

/** The most used words, case ignored; ties keep the order of first appearance. */
export function mostFrequent(
  tokens: readonly WordToken[],
  language: TextLanguage,
  withoutStopWords: boolean,
): WordCount[] {
  const counts = new Map<string, number>();
  for (const { key } of tokens) {
    if (withoutStopWords && isStopWord(key, language)) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  // A stable sort: the map holds the words in the order they first appear.
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, FREQUENCY_LIMIT)
    .map(([word, count]) => ({ word, count }));
}
