import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { FOCUSES, type Focus } from './TextAnalysisSession';

/** An alias whose preset is the part of the tool it opens on, checked by the compiler. */
export type TextAnalysisAlias = ToolAlias & { readonly preset: Focus };

/** The entry points of the tool: one page, each opening on what its name asks for (D-025). */
export const TEXT_ANALYSIS_ALIASES = [
  {
    slug: 'text-analyzer',
    path: '/text/analysis',
    title: { en: 'Text analysis', fr: 'Analyse de texte' },
    description: {
      en: 'Words, characters, sentences, reading time, frequent words and repeated phrases of a text.',
      fr: 'Mots, caractères, phrases, temps de lecture, mots fréquents et expressions répétées d’un texte.',
    },
    preset: 'overview',
    keywords: ['text statistics', 'text stats', 'statistiques de texte', 'analyser un texte'],
  },
  {
    slug: 'word-counter',
    path: '/text/word-counter',
    title: { en: 'Word counter', fr: 'Compteur de mots' },
    description: {
      en: 'Count the words, characters, sentences and paragraphs of a text as you type.',
      fr: 'Compter les mots, caractères, phrases et paragraphes d’un texte pendant que tu tapes.',
    },
    preset: 'counts',
    keywords: ['count words', 'words count', 'compter les mots', 'nombre de mots'],
  },
  {
    slug: 'character-counter',
    path: '/text/character-counter',
    title: { en: 'Character counter', fr: 'Compteur de caractères' },
    description: {
      en: 'Count characters with and without spaces, and check a limit: 280, an SMS, your own.',
      fr: 'Compter les caractères avec et sans espaces, et vérifier une limite\u00a0: 280, un SMS, la tienne.',
    },
    preset: 'limits',
    keywords: [
      'character limit',
      'sms length',
      'tweet length',
      'caractères',
      'limite de caractères',
    ],
  },
  {
    slug: 'sentence-counter',
    path: '/text/sentence-counter',
    title: { en: 'Sentence counter', fr: 'Compteur de phrases' },
    description: {
      en: 'How many sentences, and how long they are on average.',
      fr: 'Combien de phrases, et leur longueur moyenne.',
    },
    preset: 'counts',
    keywords: ['count sentences', 'nombre de phrases'],
  },
  {
    slug: 'paragraph-counter',
    path: '/text/paragraph-counter',
    title: { en: 'Paragraph counter', fr: 'Compteur de paragraphes' },
    description: {
      en: 'How many paragraphs a text has.',
      fr: 'Combien de paragraphes dans un texte.',
    },
    preset: 'counts',
    keywords: ['count paragraphs', 'nombre de paragraphes'],
  },
  {
    slug: 'line-counter',
    path: '/text/line-counter',
    title: { en: 'Line counter', fr: 'Compteur de lignes' },
    description: {
      en: 'How many lines a text or a text file has.',
      fr: 'Combien de lignes dans un texte ou un fichier texte.',
    },
    preset: 'counts',
    keywords: ['count lines', 'nombre de lignes', 'wc -l'],
  },
  {
    slug: 'reading-time',
    path: '/text/reading-time',
    title: { en: 'Reading time', fr: 'Temps de lecture' },
    description: {
      en: 'How long a text takes to read, or to say aloud, at a pace you can change.',
      fr: 'Combien de temps pour lire un texte, ou le dire à voix haute, à un rythme réglable.',
    },
    preset: 'time',
    keywords: ['speaking time', 'speech length', 'temps de parole', 'durée de lecture'],
  },
  {
    slug: 'duplicate-word-finder',
    path: '/text/duplicate-words',
    title: { en: 'Duplicate word finder', fr: 'Chasseur de mots en double' },
    description: {
      en: 'Find a word typed twice in a row, like “the the”.',
      fr: 'Trouver un mot tapé deux fois de suite, comme «\u00a0le le\u00a0».',
    },
    preset: 'duplicates',
    keywords: ['repeated word', 'double word', 'mot répété', 'mot en double', 'doublon'],
  },
  {
    slug: 'repeated-phrase-finder',
    path: '/text/repeated-phrases',
    title: { en: 'Repeated phrase finder', fr: 'Chasseur d’expressions répétées' },
    description: {
      en: 'Find the groups of 2 to 4 words a text keeps coming back to.',
      fr: 'Trouver les groupes de 2 à 4 mots auxquels un texte revient sans cesse.',
    },
    preset: 'phrases',
    keywords: ['repetitions', 'ngram', 'n-gram', 'répétitions', 'expressions répétées'],
  },
] as const satisfies readonly TextAnalysisAlias[];

export function focusOf(preset: string): Focus {
  if (!(FOCUSES as readonly string[]).includes(preset)) {
    throw new RangeError(`Unknown text analysis preset "${preset}"`);
  }
  return preset as Focus;
}
