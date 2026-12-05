import type { CatalogCategory } from '../catalog/Catalog';
import { Link } from '../router/Link';
import { ToolIcon } from './ToolIcon';
import { ToolTile } from './ToolTiles';

/** The page of one family (D-033): every one of its tools, in the tiles of the home page. */
export function CategoryPage({
  category,
}: {
  readonly category: CatalogCategory;
}): React.JSX.Element {
  const count = category.tools.length;
  return (
    <div className="category-page">
      <nav aria-label="Fil d’Ariane" className="breadcrumb">
        <Link to="/">Accueil</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{category.name}</span>
      </nav>
      <div className="category-page-head">
        <ToolIcon icon={category.icon} tint={category.tint} />
        <h1 className="display-title category-page-title">{category.name}</h1>
      </div>
      <p className="category-page-count">
        {count} {count === 1 ? 'outil' : 'outils'}
      </p>
      <div className="tile-grid">
        {category.tools.map((tool) => (
          <ToolTile key={tool.id} tool={tool} category={category} />
        ))}
      </div>
    </div>
  );
}
