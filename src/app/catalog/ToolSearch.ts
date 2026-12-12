import { LOCALES, type LocalText } from '../i18n/Locale';
import type { Catalog, CatalogEntry } from './Catalog';
import { fold } from './fold';

/** A page of a built tool (an alias, D-025): the search may open it rather than the tool's. */
export interface SearchPage {
  readonly slug: string;
  readonly path: string;
  readonly title: LocalText;
  /** Other words that name this page (« kelvin » for the temperatures). */
  readonly keywords?: readonly string[] | undefined;
}

/** What a page is found by: its titles in every language, its slug and its keywords. */
function pageText(page: SearchPage): string {
  return [allLanguages(page.title), page.slug, ...(page.keywords ?? [])].join(' ');
}

/**
 * A tool found, with the address to open: the page the query names, or the tool's own;
 * none for a tool not built yet.
 */
export interface SearchResult extends CatalogEntry {
  readonly path: string | undefined;
}

interface IndexedEntry {
  readonly entry: CatalogEntry;
  /** The tool's names alone, to rank name matches first. */
  readonly name: string;
  /** Names, aliases and family names. */
  readonly text: string;
  /** Each page but the main one, by its title in every language and its slug. */
  readonly pages: readonly { readonly path: string; readonly text: string }[];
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
   * `pagesOf` gives the pages of a built tool ("JSON en Java"): found by their titles as
   * the tool is by its other names, and opened when the query names one of them.
   */
  constructor(catalog: Catalog, pagesOf: (toolId: string) => readonly SearchPage[] = () => []) {
    this.index = catalog.categories.flatMap((category) =>
      category.tools.map((tool) => {
        const pages = pagesOf(tool.id);
        return {
          entry: { tool, category },
          name: fold(allLanguages(tool.name)),
          text: fold(
            [
              allLanguages(category.name),
              allLanguages(tool.name),
              ...tool.aliases,
              ...pages.map(pageText),
            ].join(' '),
          ),
          pages: pages
            .filter((page) => page.path !== tool.path)
            .map((page) => ({
              path: page.path,
              text: fold(pageText(page)),
            })),
        };
      }),
    );
  }

  /**
   * Matching tools, those whose name matches first, then catalogue order.
   * Nothing for a blank query.
   */
  find(query: string): readonly SearchResult[] {
    const words = fold(query)
      .split(' ')
      .filter((word) => word !== '');
    if (words.length === 0) {
      return [];
    }
    const matches = this.index.filter(({ text }) => words.every((word) => text.includes(word)));
    const byName = matches.filter(({ name }) => words.every((word) => name.includes(word)));
    const others = matches.filter((match) => !byName.includes(match));
    const has = (text: string): boolean => words.every((word) => text.includes(word));
    return [
      ...byName.map(({ entry }) => ({ ...entry, path: entry.tool.path })),
      // Named by one of its pages ("schema to java"): that page, with its options.
      ...others.map(({ entry, pages }) => ({
        ...entry,
        path: pages.find((page) => has(page.text))?.path ?? entry.tool.path,
      })),
    ];
  }
}
