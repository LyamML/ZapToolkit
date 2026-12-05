import { Catalog, type CatalogCategory, type CatalogTool } from '../catalog/Catalog';
import { FavoriteToggle } from '../favorites/FavoriteToggle';
import { useLocale } from '../i18n/LocaleContext';
import { Link } from '../router/Link';
import { ToolIcon } from './ToolIcon';
import { useSoonLabel } from './soon';

/** A tool's tile: a link with its star when built, a "coming soon" card otherwise (D-032). */
export function ToolTile({
  tool,
  category,
}: {
  readonly tool: CatalogTool;
  readonly category: CatalogCategory;
}): React.JSX.Element {
  const locale = useLocale();
  const soon = useSoonLabel();
  const name = tool.name[locale];
  const content = (
    <>
      <ToolIcon icon={tool.icon} tint={category.tint} />
      <span className="tile-name">
        <strong>{name}</strong>
      </span>
    </>
  );
  if (!Catalog.isAvailable(tool)) {
    return (
      <div className="tile is-soon">
        {content}
        <span className="tile-soon">{soon}</span>
      </div>
    );
  }
  // The star sits next to the link, not inside it: a button cannot live in a link.
  return (
    <div className="tile-wrap">
      <Link to={tool.path} className="tile">
        {content}
      </Link>
      <FavoriteToggle toolId={tool.id} toolName={name} variant="tile" />
    </div>
  );
}
