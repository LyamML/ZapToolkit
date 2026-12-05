/**
 * Code points a reader cannot see, or that change the direction of the text around them.
 * Written as numbers so the source itself never holds an invisible character.
 */
const HIDDEN_RANGES: readonly (readonly [number, number])[] = [
  [0x0000, 0x0008], // C0 controls (tab and line breaks are kept)
  [0x000b, 0x000c],
  [0x000e, 0x001f],
  [0x007f, 0x009f], // DEL and C1 controls
  [0x00ad, 0x00ad], // soft hyphen
  [0x034f, 0x034f], // combining grapheme joiner
  [0x061c, 0x061c], // Arabic letter mark
  [0x115f, 0x1160], // Hangul choseong and jungseong fillers
  [0x180e, 0x180e], // Mongolian vowel separator
  [0x200b, 0x200f], // zero-width space, joiners, direction marks
  [0x2028, 0x2029], // line and paragraph separators
  [0x202a, 0x202e], // direction embeddings and overrides
  [0x2060, 0x2064], // word joiner, invisible operators
  [0x2066, 0x2069], // direction isolates
  [0x3164, 0x3164], // Hangul filler
  [0xfe00, 0xfe0f], // variation selectors
  [0xfeff, 0xfeff], // byte order mark
  [0xe0000, 0xe007f], // tags
];

const ZERO_WIDTH_JOINER = 0x200d;
const EMOJI_VARIATIONS: readonly number[] = [0xfe0e, 0xfe0f];
const EMOJI_PRESENTATION = 0xfe0f;
const BLACK_FLAG = 0x1f3f4;
const TAG_FIRST = 0xe0020;
const TAG_LAST = 0xe007e;
const CANCEL_TAG = 0xe007f;

const EMOJI = /\p{Emoji}/u;
const PICTOGRAPH = /\p{Extended_Pictographic}/u;
const EMOJI_MODIFIER = /\p{Emoji_Modifier}/u;

function inRanges(code: number): boolean {
  return HIDDEN_RANGES.some(([first, last]) => code >= first && code <= last);
}

function matches(pattern: RegExp, code: number | undefined): boolean {
  return code !== undefined && pattern.test(String.fromCodePoint(code));
}

function isTag(code: number | undefined): boolean {
  return code !== undefined && code >= TAG_FIRST && code <= TAG_LAST;
}

/**
 * Some of these code points belong to ordinary emoji (a red heart, a family, the flag of
 * England): there they are legitimate, and revealing them would break the emoji.
 */
function isPartOfEmoji(codes: readonly number[], index: number): boolean {
  const code = codes[index] ?? 0;
  const previous = codes[index - 1];
  if (EMOJI_VARIATIONS.includes(code)) {
    return matches(EMOJI, previous);
  }
  if (code === ZERO_WIDTH_JOINER) {
    const joinsAfter =
      matches(PICTOGRAPH, previous) ||
      matches(EMOJI_MODIFIER, previous) ||
      previous === EMOJI_PRESENTATION;
    return joinsAfter && matches(PICTOGRAPH, codes[index + 1]);
  }
  if (isTag(code)) {
    return previous === BLACK_FLAG || isTag(previous);
  }
  return code === CANCEL_TAG && isTag(previous);
}

function hiddenAt(codes: readonly number[], index: number): boolean {
  return inRanges(codes[index] ?? 0) && !isPartOfEmoji(codes, index);
}

function codePoints(text: string): number[] {
  return Array.from(text, (character) => character.codePointAt(0) ?? 0);
}

/**
 * Finds the characters that can hide or reverse text, and makes them visible. Used to warn
 * and to show a read text as it really is (spec § 2.3), never to refuse it.
 */
export const HiddenCharacters = {
  contains(text: string): boolean {
    const codes = codePoints(text);
    return codes.some((_, index) => hiddenAt(codes, index));
  },

  /** Replaces each hidden character with its code point: `⟨U+202E⟩`. */
  reveal(text: string): string {
    const codes = codePoints(text);
    return codes
      .map((code, index) =>
        hiddenAt(codes, index)
          ? `⟨U+${code.toString(16).toUpperCase().padStart(4, '0')}⟩`
          : String.fromCodePoint(code),
      )
      .join('');
  },
};
