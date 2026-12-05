import type { ReactNode } from 'react';

import { Catalog, type CatalogEntry } from '../catalog/Catalog';
import { Link } from '../router/Link';
import { ToolIcon } from './ToolIcon';

interface ToolCardProps {
  readonly entry: CatalogEntry;
  /** Class of the card: its look depends on the section. */
  readonly className: string;
  readonly iconSize?: 'small' | 'medium' | 'regular';
  /** Where the card leads, when not the tool's own address (an alias, D-030). */
  readonly to?: string;
  /** What follows the icon; the tool's name by default. */
  readonly children?: ReactNode;
}

/**
 * A tool in a list or a grid of the home page: a link once the tool is built, a plain
 * card marked "bientôt" until then (D-032).
 */
export function ToolCard({
  entry,
  className,
  iconSize = 'medium',
  to,
  children,
}: ToolCardProps): React.JSX.Element {
  const { tool, category } = entry;
  const content = (
    <>
      <ToolIcon icon={tool.icon} tint={category.tint} size={iconSize} />
      {children ?? <strong className="tool-card-name">{tool.name}</strong>}
    </>
  );
  if (!Catalog.isAvailable(tool)) {
    return (
      <div className={`${className} is-soon`}>
        {content}
        <span className="soon-tag">bientôt</span>
      </div>
    );
  }
  return (
    <Link to={to ?? tool.path} className={className}>
      {content}
    </Link>
  );
}
