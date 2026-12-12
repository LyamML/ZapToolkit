import type { WordLanguage } from '../../engines/random/WordList';

/** Sizes of the two lists, known before they load, for the line under the language. */
export const WORD_LIST_SIZES: Readonly<Record<WordLanguage, number>> = { en: 7772, fr: 7776 };

/** Easy codes of a length, as examples: 000000, 123456 and 987654 for 6 digits. */
export function easyExamples(digits: number): string[] {
  const examples = ['0'.repeat(digits)];
  if (digits <= 10) {
    // From 1 (123456) when it fits, from 0 for 10 digits (0123456789).
    const first = digits <= 9 ? 1 : 0;
    examples.push(
      Array.from({ length: digits }, (_, i) => String(first + i)).join(''),
      Array.from({ length: digits }, (_, i) => String(9 - i)).join(''),
    );
  }
  return examples;
}
