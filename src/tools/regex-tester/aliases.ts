import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { RegexStart } from './RegexSession';

/** What the page shows first: a view of the results, or a panel above them. */
export const REGEX_PRESETS = ['matches', 'split', 'list', 'library', 'escape'] as const;
export type RegexPreset = (typeof REGEX_PRESETS)[number];

/** An alias whose preset is a view of the tool, checked by the compiler. */
export type RegexAlias = ToolAlias & { readonly preset: RegexPreset };

/** The entry points of the tool: one page, five ways in (D-025). */
export const REGEX_ALIASES = [
  {
    slug: 'regex-tester',
    path: '/developer/regex',
    title: { en: 'Regex tester', fr: 'Testeur de regex' },
    description: {
      en: 'Try a regular expression on a text, with its matches, groups and replacement.',
      fr: 'Essayer une expression régulière sur un texte, avec ses correspondances, groupes et remplacement.',
    },
    preset: 'matches',
    keywords: ['regexp', 'regular expression', 'expression régulière', 'regex101', 'match'],
  },
  {
    slug: 'regex-library',
    path: '/developer/regex/library',
    title: { en: 'Regex library', fr: 'Bibliothèque de regex' },
    description: {
      en: 'Ready-made patterns for emails, URLs, dates, UUIDs and more.',
      fr: 'Des motifs tout prêts pour les e-mails, les URL, les dates, les UUID et plus.',
    },
    preset: 'library',
    keywords: ['email regex', 'url regex', 'regex pattern', 'motif'],
  },
  {
    slug: 'regex-escape',
    path: '/developer/regex/escape',
    title: { en: 'Escape text for a regex', fr: 'Échapper un texte pour une regex' },
    description: {
      en: 'Turn any text into a pattern that finds it exactly.',
      fr: 'Transformer un texte en motif qui le trouve tel quel.',
    },
    preset: 'escape',
    keywords: ['regex escape', 'escape special characters', 'échapper'],
  },
  {
    slug: 'regex-splitter',
    path: '/developer/regex/split',
    title: { en: 'Split with a regex', fr: 'Découper avec une regex' },
    description: {
      en: 'Cut a text at each match of a pattern.',
      fr: 'Couper un texte à chaque correspondance d’un motif.',
    },
    preset: 'split',
    keywords: ['split', 'regex split', 'découper'],
  },
  {
    slug: 'regex-match-extractor',
    path: '/developer/regex/extract',
    title: { en: 'Extract regex matches', fr: 'Extraire les correspondances' },
    description: {
      en: 'Every match of a pattern in a text, as a list to copy.',
      fr: 'Toutes les correspondances d’un motif dans un texte, en liste à copier.',
    },
    preset: 'list',
    keywords: ['extract', 'grep', 'extraire', 'match list'],
  },
] as const satisfies readonly RegexAlias[];

export function presetOf(preset: string): RegexPreset {
  if (!(REGEX_PRESETS as readonly string[]).includes(preset)) {
    throw new RangeError(`Unknown regex preset "${preset}"`);
  }
  return preset as RegexPreset;
}

/** The address of what the page shows: a panel first, then the view of the results. */
export function pathOf(preset: RegexPreset | 'replace'): string {
  return REGEX_ALIASES.find((alias) => alias.preset === preset)?.path ?? REGEX_ALIASES[0].path;
}

/** What the page shows first for an alias. */
export function startOf(preset: string): RegexStart {
  const start = presetOf(preset);
  if (start === 'library' || start === 'escape') return { view: 'matches', panel: start };
  return { view: start, panel: undefined };
}
