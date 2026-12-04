import type { Catalog, CatalogCategory, CatalogTool } from './Catalog';

/** The tools of one family that match a search. */
export interface ToolGroup {
  readonly category: CatalogCategory;
  readonly tools: readonly CatalogTool[];
}

/** Lower case, without accents, dashes read as spaces: "Éditeur" and "jpg-to-png" become searchable. */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface IndexedTool {
  readonly tool: CatalogTool;
  readonly text: string;
}

/**
 * Finds tools among all of the catalogue (D-032): by name, by alias (D-025) and by family
 * name. Every word of the query must appear; case and accents do not matter.
 */
export class ToolSearch {
  private readonly index: readonly { category: CatalogCategory; tools: IndexedTool[] }[];

  constructor(catalog: Catalog) {
    this.index = catalog.categories.map((category) => ({
      category,
      tools: category.tools.map((tool) => ({
        tool,
        text: fold([category.name, tool.name, ...tool.aliases].join(' ')),
      })),
    }));
  }

  /** Matching tools grouped by family, in catalogue order; nothing for a blank query. */
  search(query: string): readonly ToolGroup[] {
    const words = fold(query)
      .split(' ')
      .filter((word) => word !== '');
    if (words.length === 0) {
      return [];
    }
    return this.index.flatMap(({ category, tools }) => {
      const matches = tools
        .filter(({ text }) => words.every((word) => text.includes(word)))
        .map(({ tool }) => tool);
      return matches.length > 0 ? [{ category, tools: matches }] : [];
    });
  }
}
