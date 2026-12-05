import { Catalog, type CatalogCategory } from '../catalog/Catalog';
import { ToolIcon } from './ToolIcon';
import { SeeAllTile, ToolTile } from './ToolTiles';

function CategorySection({ category }: { readonly category: CatalogCategory }): React.JSX.Element {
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
        {Catalog.shown(category).map((tool) => (
          <ToolTile key={tool.id} tool={tool} category={category} />
        ))}
        {Catalog.hiddenCount(category) > 0 && <SeeAllTile category={category} />}
      </div>
    </section>
  );
}

/** "Tous les outils": the first tiles of each family, then a tile to the family's page. */
export function ToolCatalog({ catalog }: { readonly catalog: Catalog }): React.JSX.Element {
  return (
    <section className="catalog" aria-labelledby="tous-les-outils">
      <h2 id="tous-les-outils" className="display-title catalog-title">
        Tous les outils
      </h2>
      <div className="categories">
        {catalog.categories.map((category) => (
          <CategorySection key={category.id} category={category} />
        ))}
      </div>
    </section>
  );
}
