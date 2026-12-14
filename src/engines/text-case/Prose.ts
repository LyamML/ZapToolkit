import type { CaseLanguage } from './CaseConverter';
import { splitWords } from './Words';

/** Words a title keeps in lower case, but for its first one. */
const SMALL_WORDS: Readonly<Record<CaseLanguage, ReadonlySet<string>>> = {
  en: new Set(
    'a an and as at but by for if in nor of off on or per so the to up via vs yet'.split(' '),
  ),
  fr: new Set(
    'à au aux avec dans de des du en et la le les ni ou par pour sans sous sur un une'.split(' '),
  ),
};

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu;

/** The little word a French article or pronoun leaves before an apostrophe: « l’ », « qu’ ». */
const ELISION = /^(?:[ldjmnstc]|qu|jusqu|lorsqu|puisqu|quoiqu|presqu)(?=['’])/i;

/** A sentence ends here; the next letter, after any opening quote, is a capital. */
const SENTENCE_START = /(^[^\p{L}\p{N}]*|[.!?…]+["'”’»)\]]*\s+["'“«(¿¡]*)(\p{L})/gu;

/** A word with no space, written as an identifier: a snake_case, a camelCase, an XMLHttp. */
const IDENTIFIER_SIGNS = /_|[\p{Ll}\p{N}]\p{Lu}|\p{Lu}\p{Lu}\p{Ll}/u;

/** A word with a capital first letter and the rest in lower case. */
export function capitalise(word: string): string {
  const [head = '', ...tail] = Array.from(word.toLowerCase());
  return head.toUpperCase() + tail.join('');
}

/**
 * A text written as one identifier (`helloWorld`, `snake_case`) becomes its words, so that
 * it reads as a phrase; any other text is left as it is, its punctuation included.
 */
function readIdentifier(text: string): string {
  const [, before = '', core = '', after = ''] = /^(\s*)(.*?)(\s*)$/su.exec(text) ?? [];
  if (/\s/u.test(core) || !IDENTIFIER_SIGNS.test(core)) return text;
  const words = splitWords(core);
  return words.length < 2 ? text : before + words.join(' ') + after;
}

function titleLine(line: string, language: CaseLanguage): string {
  const small = SMALL_WORDS[language];
  let first = true;
  const titled = (word: string): string => {
    const lowered = word.toLowerCase();
    const text = !first && small.has(lowered) ? lowered : capitalise(word);
    first = false;
    return text;
  };
  return readIdentifier(line).replace(WORD, (word) => {
    const elision = language === 'fr' ? ELISION.exec(word) : null;
    if (elision === null) return titled(word);
    const [prefix = ''] = elision;
    const head = first ? capitalise(prefix) : prefix.toLowerCase();
    first = false;
    return head + word.charAt(prefix.length) + titled(word.slice(prefix.length + 1));
  });
}

/** Title Case: each word capitalised but the small ones of the language, but for the first. */
export function titleCase(text: string, language: CaseLanguage): string {
  return text
    .split('\n')
    .map((line) => titleLine(line, language))
    .join('\n');
}

/** Sentence case: the first letter of each sentence capitalised, all the rest in lower case. */
export function sentenceCase(text: string): string {
  return readIdentifier(text)
    .toLowerCase()
    .replace(SENTENCE_START, (_match, lead: string, letter: string) => lead + letter.toUpperCase());
}
