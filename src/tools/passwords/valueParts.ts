import { kindOf } from '../../engines/random/CharacterSet';
import type { Separator } from '../../engines/random/PassphrasePolicy';

/** What a hidden value shows: always as many dots, so the length does not show either. */
export const MASK = '•'.repeat(12);

/** A run of a value drawn on screen: plain, a digit, a symbol or a separator (spec § 3). */
export interface ValuePart {
  readonly text: string;
  readonly kind: 'plain' | 'digit' | 'symbol' | 'separator';
}

/**
 * Splits a password into runs of the same kind, so digits and symbols can take another
 * colour. The colour only helps reading: the text stays the same without it.
 */
export function passwordParts(value: string): ValuePart[] {
  const parts: ValuePart[] = [];
  for (const char of Array.from(value)) {
    const charKind = kindOf(char);
    const kind = charKind === 'digit' || charKind === 'symbol' ? charKind : 'plain';
    const last = parts.at(-1);
    if (last?.kind === kind) {
      parts[parts.length - 1] = { text: last.text + char, kind };
    } else {
      parts.push({ text: char, kind });
    }
  }
  return parts;
}

/** The words of a passphrase, each followed by its separator, the added digit apart. */
export function phraseWords(value: string, separator: Separator): ValuePart[][] {
  const words = value.split(separator);
  return words.map((word, index) => {
    const match = /^(\D*)(\d?)$/.exec(word);
    const letters = match?.[1] ?? word;
    const digit = match?.[2] ?? '';
    const parts: ValuePart[] = [{ text: letters, kind: 'plain' }];
    if (digit !== '') parts.push({ text: digit, kind: 'digit' });
    if (index < words.length - 1) parts.push({ text: separator, kind: 'separator' });
    return parts;
  });
}

/**
 * A PIN in groups of 3 or 4 digits, for reading only (spec A3): 402 719, 1234 567.
 * Up to 5 digits it stays in one piece.
 */
export function pinGroups(value: string): string[] {
  if (value.length <= 5) {
    return [value];
  }
  const count = Math.ceil(value.length / 4);
  const base = Math.floor(value.length / count);
  const longer = value.length % count;
  const groups: string[] = [];
  let start = 0;
  for (let i = 0; i < count; i++) {
    const size = base + (i < longer ? 1 : 0);
    groups.push(value.slice(start, start + size));
    start += size;
  }
  return groups;
}
