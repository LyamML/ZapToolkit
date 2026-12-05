import { LOCALES, type Locale } from '../i18n/Locale';
import { Catalog, type CatalogTool } from './Catalog';
import { fold, queryWords } from './fold';

/** How many other names a match shows under its sentence. */
const ALSO_SHOWN = 3;

/** A tool that matches the filter, with the other names that matched (D-032). */
export interface ToolMatch {
  readonly tool: CatalogTool;
  /**
   * When neither the name nor the sentence shown matches: the name in the other language
   * and the aliases that do, so the user sees why the tool is there.
   */
  readonly also: readonly string[];
}

interface IndexedTool {
  readonly tool: CatalogTool;
  /** Names and sentences in every language, and the aliases. */
  readonly text: string;
}

function containsAll(text: string, words: readonly string[]): boolean {
  const folded = fold(text);
  return words.every((word) => folded.includes(word));
}

function containsAny(text: string, words: readonly string[]): boolean {
  const folded = fold(text);
  return words.some((word) => folded.includes(word));
}

/**
 * Filters the tools of one family page (D-048): by name and by sentence in English and in
 * French (D-042), and by alias (D-025). Every word of the query must appear.
 */
export class ToolFilter {
  private readonly index: readonly IndexedTool[];

  constructor(tools: readonly CatalogTool[]) {
    this.index = tools.map((tool) => ({
      tool,
      text: fold(
        [
          ...LOCALES.flatMap((locale) => [tool.name[locale], tool.summary[locale]]),
          ...tool.aliases,
        ].join(' '),
      ),
    }));
  }

  /** The matching tools in catalogue order; every tool for a blank query. */
  match(query: string, locale: Locale): readonly ToolMatch[] {
    const words = queryWords(query);
    return this.index
      .filter(({ text }) => words.every((word) => text.includes(word)))
      .map(({ tool }) => ({ tool, also: ToolFilter.otherNames(tool, words, locale) }));
  }

  private static otherNames(
    tool: CatalogTool,
    words: readonly string[],
    locale: Locale,
  ): readonly string[] {
    if (words.length === 0 || containsAll(`${tool.name[locale]} ${tool.summary[locale]}`, words)) {
      return [];
    }
    const candidates = [
      ...LOCALES.filter((other) => other !== locale).map((other) => tool.name[other]),
      ...tool.aliases.map((alias) => alias.replaceAll('-', ' ')),
    ];
    const seen = new Set<string>();
    const names: string[] = [];
    for (const candidate of candidates) {
      const key = fold(candidate);
      if (!seen.has(key) && containsAny(candidate, words)) {
        seen.add(key);
        names.push(candidate);
      }
    }
    return names.slice(0, ALSO_SHOWN);
  }
}

/** The orders of a family page (D-048): popularity waits for audience figures (D-035). */
export type ToolOrder = 'recommended' | 'a-z' | 'recent';

/**
 * Sorts the matches. "recommended": built tools first, then catalogue order. "a-z": by the
 * name shown, in the alphabet of its language. "recent": the tools in `recent` (last used
 * first) come first, the others follow in the recommended order.
 */
export function sortTools(
  matches: readonly ToolMatch[],
  order: ToolOrder,
  locale: Locale,
  recent: readonly string[] = [],
): readonly ToolMatch[] {
  const recommended = [
    ...matches.filter(({ tool }) => Catalog.isAvailable(tool)),
    ...matches.filter(({ tool }) => !Catalog.isAvailable(tool)),
  ];
  if (order === 'a-z') {
    const collator = new Intl.Collator(locale, { sensitivity: 'base' });
    return [...matches].sort((a, b) => collator.compare(a.tool.name[locale], b.tool.name[locale]));
  }
  if (order === 'recent') {
    const rank = (id: string): number => {
      const at = recent.indexOf(id);
      return at === -1 ? recent.length : at;
    };
    // Array sort is stable: tools never used keep the recommended order.
    return [...recommended].sort((a, b) => rank(a.tool.id) - rank(b.tool.id));
  }
  return recommended;
}
