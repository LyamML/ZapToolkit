import { Catalog, type CatalogCategory, type CatalogTool } from '../catalog/Catalog';
import { FavoriteToggle } from '../favorites/FavoriteToggle';
import { Link } from '../router/Link';
import { ToolIcon } from './ToolIcon';

/** A tool's tile: a link with its star when built, a "coming soon" card otherwise (D-032). */
export function ToolTile({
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

/** Last tile of a family on the home page: "+N, see the N tools", to the family's page. */
export function SeeAllTile({
  category,
}: {
  readonly category: CatalogCategory;
}): React.JSX.Element {
  return (
    <Link to={category.path} className={`tile tile-more tint-${category.tint}`}>
      <span className="tile-more-count">+{Catalog.hiddenCount(category)}</span>
      <span className="tile-more-label">
        Voir les {category.tools.length} outils {category.name} →
      </span>
    </Link>
  );
}
