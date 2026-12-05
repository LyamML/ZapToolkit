import { FavoriteToggle } from '../../app/favorites/FavoriteToggle';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { Link } from '../../app/router/Link';
import { Icon } from '../../ui/icons';
import { ORGANIZER_ALIASES } from './aliases';
import { PRESETS } from './presets';

/** Id of the organiser in the registry and the catalogue: its favourite is shared by all aliases. */
export const PDF_ORGANIZER_ID = 'pdf-organizer';
const TOOL_NAME = 'Organiseur PDF';

/**
 * The dark band on top of the organiser: where it sits in the site, its name, its
 * favourite star, and one tab per entry point (merge, split…), each with its own address.
 */
export function OrganizerHeader({ alias }: { readonly alias: ToolAlias }): React.JSX.Element {
  return (
    <div className="tool-band">
      <svg className="tool-band-bolt" viewBox="20 12 52 68" aria-hidden="true">
        <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
      </svg>
      <div className="tool-band-inner">
        <nav aria-label="Fil d’Ariane" className="tool-band-breadcrumb">
          <Link to="/">Accueil</Link>
          <Icon name="chevron-right" size={14} />
          <Link to="/pdf">PDF</Link>
        </nav>
        <div className="tool-band-title">
          <span className="tool-band-icon">
            <Icon name="file" size={29} />
          </span>
          <div>
            <h1 className="display-title">{TOOL_NAME}</h1>
            <p>{alias.description}</p>
          </div>
          <FavoriteToggle toolId={PDF_ORGANIZER_ID} toolName={TOOL_NAME} variant="band" />
        </div>
        <nav aria-label="Variantes de l’outil" className="tool-band-tabs">
          {ORGANIZER_ALIASES.map((entry) => (
            <Link
              key={entry.path}
              to={entry.path}
              aria-current={entry.path === alias.path ? 'page' : undefined}
            >
              {PRESETS[entry.preset].tabLabel}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
