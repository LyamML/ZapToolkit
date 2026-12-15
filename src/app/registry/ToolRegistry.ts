import type { ComponentType, LazyExoticComponent } from 'react';

import type { LocalText } from '../i18n/Locale';

/**
 * One way into a tool: its own address, title and preset options (D-025).
 * "Merge PDF" and "Split PDF" are two aliases of the same PDF organiser.
 */
export interface ToolAlias {
  /** Stable internal id, from the backlog (e.g. `pdf-merge`). */
  readonly slug: string;
  /** Public address, in English (D-042). */
  readonly path: string;
  readonly title: LocalText;
  readonly description: LocalText;
  /** Tells the tool page which options to start with. */
  readonly preset: string;
  /** Other words the search finds this page by (« kelvin », « psi »); none by default. */
  readonly keywords?: readonly string[];
  /**
   * True when the page also answers every address under its own (`/developer/http-status/404`):
   * the page reads the rest of the address itself. An alias with its own path comes first.
   */
  readonly subPaths?: boolean;
}

export interface ToolPageProps {
  readonly alias: ToolAlias;
}

export interface ToolDefinition {
  readonly id: string;
  /** The first alias is the tool's main page. */
  readonly aliases: readonly ToolAlias[];
  /** Other names people search for (backlog slugs without a page of their own). */
  readonly keywords: readonly string[];
  /** False when the files the tool opens must never go into the recent files. */
  readonly recentFiles?: boolean;
  /** The page, loaded on demand (`React.lazy`) so each tool only downloads its own code. */
  readonly page: LazyExoticComponent<ComponentType<ToolPageProps>>;
}

export interface ToolMatch {
  readonly tool: ToolDefinition;
  readonly alias: ToolAlias;
}

/** Every tool of the site. Adding a tool means adding a definition, nothing else. */
export class ToolRegistry {
  private readonly byPath = new Map<string, ToolMatch>();

  constructor(readonly tools: readonly ToolDefinition[]) {
    for (const tool of tools) {
      if (tool.aliases.length === 0) {
        throw new Error(`Tool ${tool.id} has no alias`);
      }
      for (const alias of tool.aliases) {
        const path = normalise(alias.path);
        if (this.byPath.has(path)) {
          throw new Error(`Path ${path} is already used`);
        }
        this.byPath.set(path, { tool, alias });
      }
    }
  }

  /** The pages of a tool, for the search; none for a tool not built. */
  readonly pagesOf = (toolId: string): readonly ToolAlias[] =>
    this.tools.find((tool) => tool.id === toolId)?.aliases ?? [];

  resolve(pathname: string): ToolMatch | undefined {
    const path = normalise(pathname);
    const exact = this.byPath.get(path);
    if (exact !== undefined) return exact;
    for (let end = path.lastIndexOf('/'); end > 0; end = path.lastIndexOf('/', end - 1)) {
      const parent = this.byPath.get(path.slice(0, end));
      if (parent?.alias.subPaths === true) return parent;
    }
    return undefined;
  }
}

function normalise(path: string): string {
  const trimmed = path.toLowerCase().replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}
