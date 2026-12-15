/** The scripts the scanner tells apart; any other letter counts as "Other". */
export const SCRIPTS = [
  'Latin',
  'Cyrillic',
  'Greek',
  'Armenian',
  'Hebrew',
  'Arabic',
  'Devanagari',
  'Bengali',
  'Thai',
  'Georgian',
  'Hangul',
  'Hiragana',
  'Katakana',
  'Han',
  'Bopomofo',
  'Other',
] as const;

export type ScriptName = (typeof SCRIPTS)[number];

/** Scripts written together in one word without being "mixed": Japanese, Chinese, Korean. */
const EAST_ASIAN = new Set<ScriptName>(['Han', 'Hiragana', 'Katakana', 'Hangul', 'Bopomofo']);

/** Letters of other alphabets that pass for a Latin letter, as `hex:letter`. */
const LOOKALIKES = new Map<number, string>(
  // Cyrillic, small then capital.
  (
    '0430:a 0435:e 043E:o 0440:p 0441:c 0443:y 0445:x 0456:i 0458:j 0455:s 0501:d 051B:q 051D:w ' +
    '04BB:h 04CF:l 0475:v ' +
    '0410:A 0412:B 0415:E 041A:K 041C:M 041D:H 041E:O 0420:P 0421:C 0422:T 0425:X 0406:I 0408:J ' +
    '0405:S 051A:Q 051C:W 0474:V 04C0:I ' +
    // Greek, capital then small.
    '0391:A 0392:B 0395:E 0396:Z 0397:H 0399:I 039A:K 039C:M 039D:N 039F:O 03A1:P 03A4:T 03A5:Y ' +
    '03A7:X 03BF:o 03BD:v 03B9:i 03B1:a 03C1:p 03C5:u 03BA:k ' +
    // Armenian.
    '0585:o 057D:u'
  )
    .split(' ')
    .map((entry) => {
      const [hex = '', letter = ''] = entry.split(':');
      return [Number.parseInt(hex, 16), letter] as const;
    }),
);

const SCRIPT_PATTERNS: readonly (readonly [ScriptName, RegExp])[] = [
  ['Latin', /\p{Script=Latin}/u],
  ['Cyrillic', /\p{Script=Cyrillic}/u],
  ['Greek', /\p{Script=Greek}/u],
  ['Armenian', /\p{Script=Armenian}/u],
  ['Hebrew', /\p{Script=Hebrew}/u],
  ['Arabic', /\p{Script=Arabic}/u],
  ['Devanagari', /\p{Script=Devanagari}/u],
  ['Bengali', /\p{Script=Bengali}/u],
  ['Thai', /\p{Script=Thai}/u],
  ['Georgian', /\p{Script=Georgian}/u],
  ['Hangul', /\p{Script=Hangul}/u],
  ['Hiragana', /\p{Script=Hiragana}/u],
  ['Katakana', /\p{Script=Katakana}/u],
  ['Han', /\p{Script=Han}/u],
  ['Bopomofo', /\p{Script=Bopomofo}/u],
];

const LETTER = /\p{L}/u;
const WORD_PART = /[\p{L}\p{M}\p{N}]/u;

/** What a code point is to the scanner: part of a word, and the script of its letter if it is one. */
interface Reading {
  readonly inWord: boolean;
  /** Index in `SCRIPTS` of the script of a letter; -1 for what is not a letter. */
  readonly script: number;
}

export interface Lookalike {
  /** UTF-16 offset in the scanned text. */
  readonly offset: number;
  readonly character: string;
  readonly codePoint: number;
  readonly script: ScriptName;
  /** The Latin letter it passes for. */
  readonly looksLike: string;
}

export interface MixedWord {
  readonly offset: number;
  readonly word: string;
  /** In the order of their first letter. */
  readonly scripts: readonly ScriptName[];
}

export interface ScriptShare {
  readonly script: ScriptName;
  readonly letters: number;
}

/** What a scan finds: plain data, so that it can cross from a Web Worker to the page. */
export interface ConfusableReport {
  /** The scripts of the letters, the largest first. */
  readonly scripts: readonly ScriptShare[];
  /** The script most letters are written in. */
  readonly dominant: ScriptName | undefined;
  /** The lookalikes in the order of the text, as many as the limit allows. */
  readonly lookalikes: readonly Lookalike[];
  readonly lookalikeCount: number;
  readonly mixedWords: readonly MixedWord[];
  readonly mixedWordCount: number;
}

export interface ScanOptions {
  /** How many lookalikes to keep (all are counted): the table marks them, so many. */
  readonly lookalikeLimit?: number;
  /** How many mixed words to keep (all are counted): the page lists a few. */
  readonly mixedWordLimit?: number;
}

const DEFAULT_LOOKALIKE_LIMIT = 50_000;
const DEFAULT_MIXED_WORD_LIMIT = 200;

const LATIN = SCRIPTS.indexOf('Latin');

/**
 * Looks for the letters that pass for Latin ones: a Cyrillic "а" in "paypal", a Greek "ο" in
 * "Google", and for words that mix alphabets. A text written in Cyrillic or Greek is not
 * suspect for it: a lookalike counts in a word with a Latin letter, or in a word made only of
 * lookalikes inside a text that is mostly Latin.
 */
export class ConfusableScanner {
  readonly #readings = new Map<number, Reading>();

  scan(text: string, options: ScanOptions = {}): ConfusableReport {
    const lookalikeLimit = options.lookalikeLimit ?? DEFAULT_LOOKALIKE_LIMIT;
    const mixedWordLimit = options.mixedWordLimit ?? DEFAULT_MIXED_WORD_LIMIT;
    const totals = new Array<number>(SCRIPTS.length).fill(0);
    const lookalikes: Lookalike[] = [];
    const mixedWords: MixedWord[] = [];
    let lookalikeCount = 0;
    let mixedWordCount = 0;

    // The word being read: where it starts, its letters by script, in the order met, and the
    // lookalikes it holds. Reused from one word to the next.
    let wordStart = -1;
    const wordCounts = new Array<number>(SCRIPTS.length).fill(0);
    const wordScripts: number[] = [];
    let wordLetters = 0;
    let wordLookalikes: Lookalike[] = [];
    const lookalikesPending: Lookalike[][] = [];
    // The lookalikes are decided once the dominant script is known: a whole word of them
    // counts only in a Latin text. Words of only lookalikes wait here until then.
    const onlyLookalikeWords: Lookalike[][] = [];

    const endWord = (end: number): void => {
      if (wordScripts.length > 1) {
        const alphabetic = wordScripts.filter(
          (index) => !EAST_ASIAN.has(SCRIPTS[index] ?? 'Other'),
        );
        if (alphabetic.length >= 2) {
          mixedWordCount++;
          if (mixedWords.length < mixedWordLimit) {
            mixedWords.push({
              offset: wordStart,
              word: text.slice(wordStart, end),
              scripts: wordScripts.map((index) => SCRIPTS[index] ?? 'Other'),
            });
          }
        }
      }
      if (wordLookalikes.length > 0) {
        if (wordCounts[LATIN] !== 0) lookalikesPending.push(wordLookalikes);
        else if (wordLookalikes.length === wordLetters) onlyLookalikeWords.push(wordLookalikes);
      }
      for (const index of wordScripts) wordCounts[index] = 0;
      wordScripts.length = 0;
      wordLetters = 0;
      wordLookalikes = [];
      wordStart = -1;
    };

    for (let offset = 0; offset < text.length;) {
      const unit = text.charCodeAt(offset);
      let codePoint = unit;
      let width = 1;
      let inWord: boolean;
      let script: number;
      if (unit < 0x80) {
        // Basic Latin, without a lookup.
        const letter = (unit >= 0x41 && unit <= 0x5a) || (unit >= 0x61 && unit <= 0x7a);
        inWord = letter || (unit >= 0x30 && unit <= 0x39);
        script = letter ? LATIN : -1;
      } else {
        codePoint = text.codePointAt(offset) ?? unit;
        width = codePoint > 0xffff ? 2 : 1;
        const reading = this.#read(codePoint);
        inWord = reading.inWord;
        script = reading.script;
      }
      if (inWord) {
        if (wordStart < 0) wordStart = offset;
        if (script >= 0) {
          totals[script] = (totals[script] ?? 0) + 1;
          wordLetters++;
          if (wordCounts[script] === 0) wordScripts.push(script);
          wordCounts[script] = (wordCounts[script] ?? 0) + 1;
          const looksLike = codePoint < 0x80 ? undefined : LOOKALIKES.get(codePoint);
          if (looksLike !== undefined) {
            wordLookalikes.push({
              offset,
              character: String.fromCodePoint(codePoint),
              codePoint,
              script: SCRIPTS[script] ?? 'Other',
              looksLike,
            });
          }
        }
      } else if (wordStart >= 0) {
        endWord(offset);
      }
      offset += width;
    }
    if (wordStart >= 0) endWord(text.length);

    const scripts = totals
      .map((letters, index) => ({ script: SCRIPTS[index] ?? 'Other', letters }))
      .filter((share) => share.letters > 0)
      .sort((a, b) => b.letters - a.letters || a.script.localeCompare(b.script));
    const dominant = scripts[0]?.script;

    const flagged =
      dominant === 'Latin' ? [...lookalikesPending, ...onlyLookalikeWords] : lookalikesPending;
    for (const word of flagged) {
      for (const found of word) {
        lookalikeCount++;
        lookalikes.push(found);
      }
    }
    lookalikes.sort((a, b) => a.offset - b.offset);
    lookalikes.length = Math.min(lookalikes.length, lookalikeLimit);
    return { scripts, dominant, lookalikes, lookalikeCount, mixedWords, mixedWordCount };
  }

  #read(codePoint: number): Reading {
    const known = this.#readings.get(codePoint);
    if (known !== undefined) return known;
    const character = String.fromCodePoint(codePoint);
    let reading: Reading;
    if (!WORD_PART.test(character)) {
      reading = { inWord: false, script: -1 };
    } else if (!LETTER.test(character)) {
      reading = { inWord: true, script: -1 };
    } else {
      const found = SCRIPT_PATTERNS.find(([, pattern]) => pattern.test(character))?.[0] ?? 'Other';
      reading = { inWord: true, script: SCRIPTS.indexOf(found) };
    }
    this.#readings.set(codePoint, reading);
    return reading;
  }
}
