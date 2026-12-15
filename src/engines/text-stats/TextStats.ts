import { graphemeStarts } from '../unicode/Graphemes';
import type { TextLanguage } from './Language';
import { mostFrequent, type WordCount } from './Frequency';
import {
  findDuplicatedWords,
  PhraseFinder,
  type DuplicatedWords,
  type RepeatedPhrase,
} from './Phrases';
import { tokenise, type WordToken } from './WordTokens';

export interface TextCounts {
  readonly words: number;
  /** Characters as a reader sees them (grapheme clusters), spaces included. */
  readonly characters: number;
  readonly charactersWithoutSpaces: number;
  readonly sentences: number;
  readonly paragraphs: number;
  readonly lines: number;
}

export interface TextAverages {
  /** Letters and digits per word. */
  readonly wordLength: number;
  /** Words per sentence. */
  readonly sentenceLength: number;
}

export interface TextAnalysis {
  readonly counts: TextCounts;
  readonly averages: TextAverages;
  readonly frequent: readonly WordCount[];
  readonly frequentWithoutStopWords: readonly WordCount[];
  readonly phrases: readonly RepeatedPhrase[];
  readonly phrasesWithoutStopWords: readonly RepeatedPhrase[];
  readonly duplicates: DuplicatedWords;
}

const WORD_OR_NUMBER = /[\p{L}\p{N}]/u;
const NOT_LETTER = /[^\p{L}\p{N}]/gu;
const WHITESPACE = /^\s$/u;

/** Reads a text once and gives its figures; pure, so it can run in a Web Worker. */
export class TextStats {
  analyse(text: string, language: TextLanguage): TextAnalysis {
    const tokens = tokenise(text, language);
    const sentences = countSentences(text, language);
    const phrases = new PhraseFinder(text, tokens, language);
    return {
      counts: {
        words: tokens.length,
        ...countCharacters(text),
        sentences,
        paragraphs: countParagraphs(text),
        lines: countLines(text),
      },
      averages: {
        wordLength: letterCount(tokens) / Math.max(tokens.length, 1),
        sentenceLength: tokens.length / Math.max(sentences, 1),
      },
      frequent: mostFrequent(tokens, language, false),
      frequentWithoutStopWords: mostFrequent(tokens, language, true),
      phrases: phrases.find(false),
      phrasesWithoutStopWords: phrases.find(true),
      duplicates: findDuplicatedWords(text, tokens),
    };
  }
}

function letterCount(tokens: readonly WordToken[]): number {
  let total = 0;
  for (const { text } of tokens) total += text.replace(NOT_LETTER, '').length;
  return total;
}

function countCharacters(text: string): {
  characters: number;
  charactersWithoutSpaces: number;
} {
  const starts = graphemeStarts(text);
  let spaces = 0;
  for (const start of starts) {
    if (WHITESPACE.test(text.charAt(start))) spaces++;
  }
  return { characters: starts.length, charactersWithoutSpaces: starts.length - spaces };
}

function countSentences(text: string, language: TextLanguage): number {
  const segmenter = new Intl.Segmenter(language, { granularity: 'sentence' });
  let count = 0;
  for (const { segment } of segmenter.segment(text)) {
    if (WORD_OR_NUMBER.test(segment)) count++;
  }
  return count;
}

function countParagraphs(text: string): number {
  return text.split(/(?:\r\n|\r|\n)[^\S\r\n]*(?:(?:\r\n|\r|\n)[^\S\r\n]*)+/u).filter(hasContent)
    .length;
}

function hasContent(block: string): boolean {
  return block.trim() !== '';
}

function countLines(text: string): number {
  if (text === '') return 0;
  const breaks = text.match(/\r\n|\r|\n/gu)?.length ?? 0;
  return /[\r\n]$/u.test(text) ? breaks : breaks + 1;
}
