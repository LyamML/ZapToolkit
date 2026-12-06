import { LOCALES, type LocalText } from '../i18n/Locale';
import type { Catalog, CatalogEntry } from './Catalog';
import { fold } from './fold';

interface IndexedEntry {
  readonly entry: CatalogEntry;
  /** The tool's names alone, to rank name matches first. */
  readonly name: string;
  /** Names, aliases and family names. */
  readonly text: string;
}

/** A name in every language: the search finds a tool whatever the language shown (D-042). */
function allLanguages(text: LocalText): string {
  return LOCALES.map((locale) => text[locale]).join(' ');
}

/**
 * Finds tools among all of the catalogue (D-032): by name, by alias (D-025) and by family
 * name, in English and in French (D-042). Every word of the query must appear; case and
 * accents do not matter.
 */
export class ToolSearch {
  private readonly index: readonly IndexedEntry[];

  /**
   * `titlesOf` gives the titles of a built tool's pages ("JSON en Java"): found as its
   * other names are.
   */
  constructor(catalog: Catalog, titlesOf: (toolId: string) => readonly LocalText[] = () => []) {
    this.index = catalog.categories.flatMap((category) =>
      category.tools.map((tool) => ({
        entry: { tool, category },
        name: fold(allLanguages(tool.name)),
        text: fold(
          [
            allLanguages(category.name),
            allLanguages(tool.name),
            ...tool.aliases,
            ...titlesOf(tool.id).map(allLanguages),
          ].join(' '),
        ),
      })),
    );
  }

  /**
   * Matching tools, those whose name matches first, then catalogue order.
   * Nothing for a blank query.
   */
  find(query: string): readonly CatalogEntry[] {
    const words = fold(query)
      .split(' ')
      .filter((word) => word !== '');
    if (words.length === 0) {
      return [];
    }
    const matches = this.index.filter(({ text }) => words.every((word) => text.includes(word)));
    const byName = matches.filter(({ name }) => words.every((word) => name.includes(word)));
    const others = matches.filter((match) => !byName.includes(match));
    return [...byName, ...others].map(({ entry }) => entry);
  }
}
