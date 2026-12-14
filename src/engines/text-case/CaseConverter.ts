import { stripAccents } from './Accents';
import { capitalise, sentenceCase, titleCase } from './Prose';
import { splitWords } from './Words';

/** The cases the tool writes, in the order it shows them. */
export const CASE_STYLES = [
  'camel',
  'pascal',
  'snake',
  'kebab',
  'constant',
  'dot',
  'path',
  'lower',
  'upper',
  'title',
  'sentence',
] as const;
export type CaseStyle = (typeof CASE_STYLES)[number];

/** The language of the text, which decides the small words of a title. */
export type CaseLanguage = 'en' | 'fr';

export interface CaseOptions {
  readonly language: CaseLanguage;
  /** Take the accents off in the identifier cases (camel to path); the others keep them. */
  readonly stripAccents: boolean;
  /** Convert each line on its own, for a list of identifiers, rather than the text as one. */
  readonly lineByLine: boolean;
}

export const DEFAULT_CASE_OPTIONS: CaseOptions = {
  language: 'en',
  stripAccents: false,
  lineByLine: false,
};

/** How an identifier case writes its words: each one's form, and what goes between them. */
interface WordsLayout {
  readonly first: (word: string) => string;
  readonly next: (word: string) => string;
  readonly separator: string;
}

/** An apostrophe between two letters, straight or curly. */
const APOSTROPHE_IN_WORD = /(?<=[\p{L}\p{N}])['’](?=[\p{L}\p{N}])/gu;

const lower = (word: string): string => word.toLowerCase();
const upper = (word: string): string => word.toUpperCase();

const IDENTIFIER_LAYOUTS: Readonly<Partial<Record<CaseStyle, WordsLayout>>> = {
  camel: { first: lower, next: capitalise, separator: '' },
  pascal: { first: capitalise, next: capitalise, separator: '' },
  snake: { first: lower, next: lower, separator: '_' },
  kebab: { first: lower, next: lower, separator: '-' },
  constant: { first: upper, next: upper, separator: '_' },
  dot: { first: lower, next: lower, separator: '.' },
  path: { first: lower, next: lower, separator: '/' },
};

/**
 * Writes a text in each case: camelCase, snake_case and the other identifier cases, lower
 * and upper case, Title Case and Sentence case.
 */
export class CaseConverter {
  private readonly options: CaseOptions;

  constructor(options: Partial<CaseOptions> = {}) {
    this.options = { ...DEFAULT_CASE_OPTIONS, ...options };
  }

  convert(text: string, style: CaseStyle): string {
    return this.options.lineByLine
      ? text
          .split('\n')
          .map((line) => this.convertText(line, style))
          .join('\n')
      : this.convertText(text, style);
  }

  /** The text in every case: what the tool shows, in its order. */
  convertAll(text: string): Readonly<Record<CaseStyle, string>> {
    return Object.fromEntries(
      CASE_STYLES.map((style) => [style, this.convert(text, style)]),
    ) as Record<CaseStyle, string>;
  }

  private convertText(text: string, style: CaseStyle): string {
    const layout = IDENTIFIER_LAYOUTS[style];
    if (layout !== undefined) return this.identifier(text, layout);
    if (style === 'lower') return lower(text);
    if (style === 'upper') return upper(text);
    if (style === 'title') return titleCase(text, this.options.language);
    return sentenceCase(text);
  }

  private identifier(text: string, layout: WordsLayout): string {
    const unstressed = this.options.stripAccents ? stripAccents(text) : text;
    // « don't » is one word in English; in French « l'été » is two.
    const plain =
      this.options.language === 'en' ? unstressed.replace(APOSTROPHE_IN_WORD, '') : unstressed;
    return splitWords(plain)
      .map((word, index) => (index === 0 ? layout.first(word) : layout.next(word)))
      .join(layout.separator);
  }
}
