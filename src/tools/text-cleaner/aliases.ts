import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { PRESET_IDS, type PresetId } from '../../engines/text-clean/presets';

/** An alias whose preset is the set of options it starts with, checked by the compiler. */
export type CleanerAlias = ToolAlias & { readonly preset: PresetId };

/** The entry points of the tool: one page, each starting with the clean-up its name asks for. */
export const TEXT_CLEANER_ALIASES = [
  {
    slug: 'text-cleaner',
    path: '/text/cleaner',
    title: { en: 'Text cleaner', fr: 'Nettoyeur de texte' },
    description: {
      en: 'Tidy a text: extra spaces, blank lines, invisible characters, duplicate lines, quotes, HTML.',
      fr: 'Mettre un texte au propre : espaces en trop, lignes vides, caractères invisibles, doublons, guillemets, HTML.',
    },
    preset: 'tidy',
    keywords: ['clean text', 'cleanup', 'nettoyer un texte', 'mise au propre'],
  },
  {
    slug: 'pdf-text-cleaner',
    path: '/text/clean-pdf-text',
    title: { en: 'Clean text copied from a PDF', fr: 'Nettoyer un texte copié d’un PDF' },
    description: {
      en: 'Rejoin the lines broken inside paragraphs and the words cut by a hyphen, and drop the extra spaces.',
      fr: 'Recoller les lignes coupées au milieu des paragraphes et les mots coupés par un trait d’union, et retirer les espaces en trop.',
    },
    preset: 'pdf-text',
    keywords: ['pdf', 'copy paste', 'hyphenation', 'césure', 'copier coller'],
  },
  {
    slug: 'remove-line-breaks',
    path: '/text/remove-line-breaks',
    title: { en: 'Remove line breaks', fr: 'Supprimer les retours à la ligne' },
    description: {
      en: 'Turn a text into a single line.',
      fr: 'Mettre un texte sur une seule ligne.',
    },
    preset: 'remove-line-breaks',
    keywords: ['join lines', 'one line', 'single line', 'retours à la ligne', 'une seule ligne'],
  },
  {
    slug: 'remove-duplicate-lines',
    path: '/text/remove-duplicate-lines',
    title: { en: 'Remove duplicate lines', fr: 'Supprimer les lignes en double' },
    description: {
      en: 'Keep the first of each line, in the same order.',
      fr: 'Garder la première de chaque ligne, dans le même ordre.',
    },
    preset: 'remove-duplicate-lines',
    keywords: ['unique lines', 'dedupe', 'doublons', 'lignes uniques'],
  },
  {
    slug: 'sort-lines',
    path: '/text/sort-lines',
    title: { en: 'Sort lines', fr: 'Trier les lignes' },
    description: {
      en: 'Sort the lines A to Z or Z to A, numbers in their natural order.',
      fr: 'Trier les lignes de A à Z ou de Z à A, les nombres dans leur ordre naturel.',
    },
    preset: 'sort-lines',
    keywords: ['alphabetical', 'sort a list', 'ordre alphabétique', 'trier une liste'],
  },
  {
    slug: 'reverse-lines',
    path: '/text/reverse-lines',
    title: { en: 'Reverse lines', fr: 'Inverser l’ordre des lignes' },
    description: {
      en: 'Put the last line first and the first line last.',
      fr: 'Mettre la dernière ligne en premier et la première en dernier.',
    },
    preset: 'reverse-lines',
    keywords: ['reverse a list', 'flip lines', 'inverser une liste'],
  },
  {
    slug: 'shuffle-lines',
    path: '/text/shuffle-lines',
    title: { en: 'Shuffle lines', fr: 'Mélanger les lignes' },
    description: {
      en: 'Put the lines in a random order, and draw again as often as you like.',
      fr: 'Mettre les lignes dans un ordre aléatoire, et retirer autant de fois que tu veux.',
    },
    preset: 'shuffle-lines',
    keywords: ['random order', 'randomize a list', 'ordre aléatoire', 'tirage au sort'],
  },
  {
    slug: 'remove-empty-lines',
    path: '/text/remove-empty-lines',
    title: { en: 'Remove empty lines', fr: 'Supprimer les lignes vides' },
    description: {
      en: 'Take out the blank lines, or keep only one between paragraphs.',
      fr: 'Retirer les lignes vides, ou n’en garder qu’une entre les paragraphes.',
    },
    preset: 'remove-empty-lines',
    keywords: ['blank lines', 'empty lines', 'lignes blanches'],
  },
  {
    slug: 'trim-whitespace',
    path: '/text/trim-whitespace',
    title: { en: 'Trim whitespace', fr: 'Supprimer les espaces autour des lignes' },
    description: {
      en: 'Take the spaces and tabs off the start and the end of each line.',
      fr: 'Retirer les espaces et tabulations au début et à la fin de chaque ligne.',
    },
    preset: 'trim-whitespace',
    keywords: ['trim', 'strip', 'leading spaces', 'trailing spaces', 'espaces en fin de ligne'],
  },
  {
    slug: 'remove-extra-spaces',
    path: '/text/remove-extra-spaces',
    title: { en: 'Remove extra spaces', fr: 'Supprimer les espaces en trop' },
    description: {
      en: 'Squeeze every run of spaces into one.',
      fr: 'Ramener chaque suite d’espaces à un seul.',
    },
    preset: 'remove-extra-spaces',
    keywords: ['double spaces', 'multiple spaces', 'espaces multiples', 'doubles espaces'],
  },
  {
    slug: 'line-numbers',
    path: '/text/line-numbers',
    title: { en: 'Line numbers', fr: 'Numéros de ligne' },
    description: {
      en: 'Add a number in front of each line, or take them off a text that has them.',
      fr: 'Ajouter un numéro devant chaque ligne, ou les retirer d’un texte qui en a.',
    },
    preset: 'line-numbers',
    keywords: ['number lines', 'numbering', 'numéroter les lignes', 'numérotation'],
  },
  {
    slug: 'strip-html-tags',
    path: '/text/strip-html-tags',
    title: { en: 'Strip HTML tags', fr: 'Retirer les balises HTML' },
    description: {
      en: 'Keep the text of a web page, without its tags.',
      fr: 'Ne garder que le texte d’une page web, sans ses balises.',
    },
    preset: 'strip-html-tags',
    keywords: ['html to text', 'remove tags', 'balises', 'html vers texte'],
  },
  {
    slug: 'smart-quotes',
    path: '/text/smart-quotes',
    title: { en: 'Smart quotes', fr: 'Guillemets typographiques' },
    description: {
      en: 'Turn straight quotes into curly ones, or the other way round.',
      fr: 'Passer des guillemets droits aux guillemets courbes, ou l’inverse.',
    },
    preset: 'smart-quotes',
    keywords: ['curly quotes', 'straight quotes', 'apostrophe', 'guillemets courbes'],
  },
] as const satisfies readonly CleanerAlias[];

export function presetOf(preset: string): PresetId {
  if (!(PRESET_IDS as readonly string[]).includes(preset)) {
    throw new RangeError(`Unknown text cleaner preset "${preset}"`);
  }
  return preset as PresetId;
}
