import type { ToolAlias } from '../../app/registry/ToolRegistry';

/** What an alias chooses (spec § 1): the tab, and how it opens. */
export type CsvPreset = 'table' | 'columns' | 'missing' | 'sort-filter' | 'check';

export type CsvAlias = ToolAlias & { readonly preset: CsvPreset };

export type CsvTab = 'table' | 'columns' | 'check';

const TABS: Readonly<Record<CsvPreset, CsvTab>> = {
  table: 'table',
  columns: 'columns',
  missing: 'columns',
  'sort-filter': 'table',
  check: 'check',
};

export function isCsvPreset(preset: string): preset is CsvPreset {
  return Object.hasOwn(TABS, preset);
}

/** The tab an alias opens on; the table for an unknown one. */
export function tabOf(preset: string): CsvTab {
  return isCsvPreset(preset) ? TABS[preset] : 'table';
}

/**
 * The entry points of lot 1 (spec § 1): one page, the alias chooses the tab. The address
 * never carries a text, a filter or a column name.
 */
export const CSV_ALIASES = [
  {
    slug: 'csv-workshop',
    path: '/data/csv',
    title: { en: 'CSV workshop', fr: 'Atelier CSV' },
    description: {
      en: 'Sort, filter, clean and check a table.',
      fr: 'Trier, filtrer, nettoyer et vérifier un tableau.',
    },
    preset: 'table',
  },
  {
    slug: 'csv-analyzer',
    path: '/data/csv/analyze',
    title: { en: 'Analyze a CSV', fr: 'Analyser un CSV' },
    description: {
      en: 'The type, empty cells and values of each column.',
      fr: 'Le type, les vides et les valeurs de chaque colonne.',
    },
    preset: 'columns',
  },
  {
    slug: 'csv-missing',
    path: '/data/csv/missing',
    title: { en: 'Find empty cells', fr: 'Repérer les cellules vides' },
    description: {
      en: 'The columns with the most empty cells first.',
      fr: 'Les colonnes qui ont le plus de vides d’abord.',
    },
    preset: 'missing',
  },
  {
    slug: 'csv-sort-filter',
    path: '/data/csv/sort-filter',
    title: { en: 'Sort and filter a CSV', fr: 'Trier et filtrer un CSV' },
    description: {
      en: 'Sort, filter and search a table without changing it.',
      fr: 'Trie, filtre et cherche dans un tableau sans le changer.',
    },
    preset: 'sort-filter',
  },
  {
    slug: 'csv-validator',
    path: '/data/csv/validate',
    title: { en: 'Check a CSV', fr: 'Vérifier un CSV' },
    description: {
      en: 'Rows too short, quotes never closed and other faults of form.',
      fr: 'Lignes trop courtes, guillemets jamais fermés et autres fautes de forme.',
    },
    preset: 'check',
  },
] as const satisfies readonly CsvAlias[];
