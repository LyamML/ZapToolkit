import type { Tint } from '../app/catalog/Catalog';
import { FavoriteToggle } from '../app/favorites/FavoriteToggle';
import { Icon, type IconName } from './icons';

/** The tint of the family of the tool, the same as in the catalogue (D-046). */
export type ToolBandTint = Tint;

interface ToolBandProps {
  /** Id of the tool in the registry: its favourite is shared by all its aliases. */
  readonly toolId: string;
  /** Name of the tool, in the language of the page: the title of the page. */
  readonly toolName: string;
  /** What the tool does, in one short sentence. */
  readonly description: string;
  readonly icon: IconName;
  /** Colour of the icon square: the tint of the family of the tool (coral for PDF). */
  readonly tint: ToolBandTint;
}

/**
 * The compact dark band on top of every tool page (D-045, D-046): icon, name, what the
 * tool does and its favourite star, on one line, so the tool itself starts high on the
 * screen. The breadcrumb is in the top bar of the site.
 */
export function ToolBand({
  toolId,
  toolName,
  description,
  icon,
  tint,
}: ToolBandProps): React.JSX.Element {
  return (
    <div className="tool-band">
      <svg className="tool-band-bolt" viewBox="20 12 52 68" aria-hidden="true">
        <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
      </svg>
      <div className="tool-band-inner">
        <span className={`tool-band-icon tool-band-icon-${tint}`}>
          <Icon name={icon} size={22} />
        </span>
        <h1 className="display-title">{toolName}</h1>
        <p>{description}</p>
        <FavoriteToggle toolId={toolId} toolName={toolName} variant="band" />
      </div>
    </div>
  );
}
