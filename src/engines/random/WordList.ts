export type WordLanguage = 'en' | 'fr';

/** A passphrase word list: lowercase words, each once. Its size is what the entropy counts. */
export class WordList {
  readonly language: WordLanguage;
  readonly words: readonly string[];

  constructor(language: WordLanguage, words: readonly string[]) {
    this.language = language;
    this.words = Object.freeze([...words]);
  }

  size(): number {
    return this.words.length;
  }
}
