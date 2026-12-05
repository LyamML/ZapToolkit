import { LOCALES, type Locale } from '../i18n/Locale';
import { Catalog, type CatalogTool } from './Catalog';
import { fold, queryWords } from './fold';

/** A tool that matches the filter (D-032). */
export interface ToolMatch {
  readonly tool: CatalogTool;
  /**
   * The tool's name in the other language, when that name matched and neither the name
   * nor the sentence shown does: the user then sees why the tool is there.
   */
  readonly otherName?: string;
}

interface IndexedTool {
  readonly tool: CatalogTool;
  /** For each language shown: names in every language, that language's sentence, aliases. */
  readonly text: Readonly<Record<Locale, string>>;
}

function containsAll(text: string, words: readonly string[]): boolean {
  const folded = fold(text);
  return words.every((word) => folded.includes(word));
}

/**
 * Filters the tools of one family page (D-048): by name in English and in French (D-042),
 * by the sentence shown and by alias (D-025). Every word of the query must appear. The
 * sentence of the other language is left out: a tool must not show up for no visible reason.
 */
export class ToolFilter {
  private readonly index: readonly IndexedTool[];

  constructor(tools: readonly CatalogTool[]) {
    this.index = tools.map((tool) => {
      const names = LOCALES.map((locale) => tool.name[locale]);
      const textFor = (locale: Locale): string =>
        fold([...names, tool.summary[locale], ...tool.aliases].join(' '));
      return { tool, text: { en: textFor('en'), fr: textFor('fr') } };
    });
  }

  /** The matching tools in catalogue order; every tool for a blank query. */
  match(query: string, locale: Locale): readonly ToolMatch[] {
    const words = queryWords(query);
    return this.index
      .filter(({ text }) => words.every((word) => text[locale].includes(word)))
      .map(({ tool }) => {
        const otherName = ToolFilter.otherName(tool, words, locale);
        return otherName === undefined ? { tool } : { tool, otherName };
      });
  }

  private static otherName(
    tool: CatalogTool,
    words: readonly string[],
    locale: Locale,
  ): string | undefined {
    if (words.length === 0 || containsAll(`${tool.name[locale]} ${tool.summary[locale]}`, words)) {
      return undefined;
    }
    return LOCALES.filter((other) => other !== locale)
      .map((other) => tool.name[other])
      .find((name) => words.some((word) => fold(name).includes(word)));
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
