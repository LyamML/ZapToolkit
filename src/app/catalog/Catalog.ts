import type { IconName } from '../../ui/icons';
import type { LocalText } from '../i18n/Locale';

/** Background tint of a family: its icon squares and its "see all" tile. */
export type Tint = 'coral' | 'blue' | 'green' | 'violet' | 'yellow';

export interface CatalogTool {
  /** Same id as in the tool registry once the tool is built (e.g. `pdf-organizer`). */
  readonly id: string;
  /** Name in each language (D-042). Names marked provisional in catalogData.ts await review. */
  readonly name: LocalText;
  /**
   * What the tool does, in one short sentence per language (D-048), shown under its name.
   * Sentences marked provisional in catalogData.ts await review.
   */
  readonly summary: LocalText;
  readonly icon: IconName;
  /** Other names of the tool: the Jellykit pages it absorbs (D-025), found by the search. */
  readonly aliases: readonly string[];
  /** Public address, in English (D-042). Only built tools have one. */
  readonly path?: string;
}

export interface CatalogCategory {
  readonly id: string;
  /** Address of the family's page, in English (D-033, D-042): `/pdf`, `/data`… */
  readonly path: string;
  readonly name: LocalText;
  /** Title of the family's page: "PDF tools" (D-048). */
  readonly title: LocalText;
  /** The line under that title, in the tinted band of the page (D-048). */
  readonly summary: LocalText;
  readonly icon: IconName;
  readonly tint: Tint;
  /** How many of the first tools the home page shows; the others hide behind "+N". */
  readonly shownOnHome: number;
  /** Every tool of the family, those shown on the home page first. */
  readonly tools: readonly CatalogTool[];
}

export interface CatalogEntry {
  readonly tool: CatalogTool;
  readonly category: CatalogCategory;
}

/** The 146 tools of phase 1 (D-025, D-054), by family (D-031). */
export class Catalog {
  private readonly byId = new Map<string, CatalogEntry>();
  private readonly categoriesById = new Map<string, CatalogCategory>();
  private readonly categoriesByPath = new Map<string, CatalogCategory>();

  constructor(readonly categories: readonly CatalogCategory[]) {
    for (const category of categories) {
      if (category.shownOnHome > category.tools.length) {
        throw new Error(`Category ${category.id} shows more tools than it has`);
      }
      if (this.categoriesByPath.has(category.path)) {
        throw new Error(`Two families share the address ${category.path}`);
      }
      this.categoriesById.set(category.id, category);
      this.categoriesByPath.set(category.path, category);
      for (const tool of category.tools) {
        if (this.byId.has(tool.id)) {
          throw new Error(`Tool ${tool.id} is listed twice`);
        }
        this.byId.set(tool.id, { tool, category });
      }
    }
  }

  /** The tools of the family that the home page shows, in order. */
  static shown(category: CatalogCategory): readonly CatalogTool[] {
    return category.tools.slice(0, category.shownOnHome);
  }

  /** Tools of the family that the home page does not show: the "+N" of its last tile. */
  static hiddenCount(category: CatalogCategory): number {
    return category.tools.length - category.shownOnHome;
  }

  /** A built tool has an address; the others are announced as coming soon. */
  static isAvailable(tool: CatalogTool): tool is CatalogTool & { readonly path: string } {
    return tool.path !== undefined;
  }

  get toolCount(): number {
    return this.byId.size;
  }

  findTool(id: string): CatalogEntry | undefined {
    return this.byId.get(id);
  }

  /** The tools of these ids, in order, skipping any the catalogue lacks. */
  findTools(ids: readonly string[]): CatalogEntry[] {
    return ids.flatMap((id) => {
      const entry = this.findTool(id);
      return entry === undefined ? [] : [entry];
    });
  }

  findCategory(id: string): CatalogCategory | undefined {
    return this.categoriesById.get(id);
  }

  /** The family whose page lives at this address, if any. */
  findCategoryByPath(path: string): CatalogCategory | undefined {
    return this.categoriesByPath.get(path);
  }
}
