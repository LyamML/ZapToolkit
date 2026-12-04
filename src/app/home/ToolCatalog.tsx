import { useEffect, useMemo, useRef } from 'react';

import { Catalog, type CatalogCategory, type CatalogTool } from '../catalog/Catalog';
import { ToolSearch } from '../catalog/ToolSearch';
import { FavoriteToggle } from '../favorites/FavoriteToggle';
import { Link } from '../router/Link';
import { ToolIcon } from './ToolIcon';

/** Address of the home page filtered on one family: what "see all" and the pills open. */
function familyPath(category: CatalogCategory): string {
  return `/?famille=${category.id}`;
}

function ToolTile({
  tool,
  category,
}: {
  readonly tool: CatalogTool;
  readonly category: CatalogCategory;
}): React.JSX.Element {
  const content = (
    <>
      <ToolIcon icon={tool.icon} tint={category.tint} />
      <span className="tile-name">
        <strong>{tool.name}</strong>
      </span>
    </>
  );
  if (!Catalog.isAvailable(tool)) {
    // Not built yet: shown, but not a link (D-032).
    return (
      <div className="tile is-soon">
        {content}
        <span className="tile-soon">bientôt</span>
      </div>
    );
  }
  // The star sits next to the link, not inside it: a button cannot live in a link.
  return (
    <div className="tile-wrap">
      <Link to={tool.path} className="tile">
        {content}
      </Link>
      <FavoriteToggle toolId={tool.id} toolName={tool.name} variant="tile" />
    </div>
  );
}

function CategorySection({
  category,
  tools,
  seeAll,
}: {
  readonly category: CatalogCategory;
  readonly tools: readonly CatalogTool[];
  /** Ends the grid with the "+N, see all" tile. */
  readonly seeAll: boolean;
}): React.JSX.Element {
  const hidden = Catalog.hiddenCount(category);
  const headingId = `famille-${category.id}`;
  return (
    <section className="category" aria-labelledby={headingId}>
      <div className="category-head">
        <ToolIcon icon={category.icon} tint={category.tint} size="small" />
        <h3 id={headingId} className="category-title">
          {category.name}
        </h3>
        <span className="category-rule" />
      </div>
      <div className="tile-grid">
        {tools.map((tool) => (
          <ToolTile key={tool.id} tool={tool} category={category} />
        ))}
        {seeAll && hidden > 0 && (
          <Link to={familyPath(category)} className={`tile tile-more tint-${category.tint}`}>
            <span className="tile-more-count">+{hidden}</span>
            <span className="tile-more-label">
              Voir les {category.tools.length} outils {category.name} →
            </span>
          </Link>
        )}
      </div>
    </section>
  );
}

interface ToolCatalogProps {
  readonly catalog: Catalog;
  /** What the header search field holds: when not blank, results replace the families. */
  readonly query: string;
  /** Id of the family to show in full (`?famille=`), or null for all families. */
  readonly family: string | null;
}

/** "Tous les outils": the family shortcuts, then the tiles, by family. */
export function ToolCatalog({ catalog, query, family }: ToolCatalogProps): React.JSX.Element {
  const search = useMemo(() => new ToolSearch(catalog), [catalog]);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownFamily = useRef(family);
  const current = family === null ? undefined : catalog.findCategory(family);
  const searching = query.trim() !== '';

  // Choosing a family scrolls back to this list and tells screen readers where they are.
  useEffect(() => {
    if (shownFamily.current !== family) {
      shownFamily.current = family;
      heading.current?.focus();
    }
  }, [family]);

  let sections: React.JSX.Element[];
  if (searching) {
    sections = search
      .search(query)
      .map(({ category, tools }) => (
        <CategorySection key={category.id} category={category} tools={tools} seeAll={false} />
      ));
  } else if (current !== undefined) {
    sections = [
      <CategorySection key={current.id} category={current} tools={current.tools} seeAll={false} />,
    ];
  } else {
    sections = catalog.categories.map((category) => (
      <CategorySection
        key={category.id}
        category={category}
        tools={Catalog.shown(category)}
        seeAll
      />
    ));
  }

  return (
    <section className="catalog" aria-labelledby="tous-les-outils">
      <div className="catalog-head">
        <h2
          id="tous-les-outils"
          ref={heading}
          tabIndex={-1}
          className="display-title catalog-title"
        >
          Tous les outils
        </h2>
        <nav aria-label="Familles" className="families">
          <Link
            to="/"
            className={current === undefined ? 'pill is-current' : 'pill'}
            aria-current={current === undefined ? 'page' : undefined}
          >
            Tout
          </Link>
          {catalog.categories.map((category) => (
            <Link
              key={category.id}
              to={familyPath(category)}
              className={category === current ? 'pill is-current' : 'pill'}
              aria-current={category === current ? 'page' : undefined}
            >
              {category.name}
            </Link>
          ))}
        </nav>
      </div>
      <div className="categories">
        {sections}
        {searching && sections.length === 0 && (
          <p className="catalog-empty">Aucun outil ne correspond à « {query.trim()} ».</p>
        )}
      </div>
    </section>
  );
}
