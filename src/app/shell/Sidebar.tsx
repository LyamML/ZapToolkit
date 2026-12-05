import { useState } from 'react';

import { Icon, type IconName } from '../../ui/icons';
import { ZapIcon } from '../../ui/ZapIcon';
import { Catalog, type CatalogCategory } from '../catalog/Catalog';
import { ToolIcon } from '../home/ToolIcon';
import { Link } from '../router/Link';
import { SHORTCUTS_PATH } from './KeyboardShortcutsPage';
import { FAVORITES_PATH, RECENTS_PATH, SETTINGS_PATH } from './paths';
import { RELEASE, REPOSITORY } from './release';

/** How many tools an unfolded family lists before its "all tools" link. */
const TOOLS_UNFOLDED = 4;

interface SidebarProps {
  readonly catalog: Catalog;
  readonly pathname: string;
  /** The family of the page shown: unfolded until the user folds it. */
  readonly currentFamily: string | undefined;
  /** Opens the search palette, with the character typed on the button if any. */
  readonly onOpenSearch: (initialQuery: string) => void;
  readonly onCollapse: () => void;
}

function NavItem({
  to,
  icon,
  pathname,
  children,
}: {
  readonly to: string;
  readonly icon: IconName;
  readonly pathname: string;
  readonly children: string;
}): React.JSX.Element {
  return (
    <Link to={to} className="sidebar-item" aria-current={pathname === to ? 'page' : undefined}>
      <Icon name={icon} size={18} />
      {children}
    </Link>
  );
}

function FamilyItem({
  category,
  pathname,
  open,
  onToggle,
}: {
  readonly category: CatalogCategory;
  readonly pathname: string;
  readonly open: boolean;
  readonly onToggle: () => void;
}): React.JSX.Element {
  const count = category.tools.length;
  const listId = `famille-${category.id}`;
  return (
    <li>
      <div className="sidebar-family">
        <Link
          to={category.path}
          className="sidebar-family-link"
          aria-current={pathname === category.path ? 'page' : undefined}
        >
          <ToolIcon icon={category.icon} tint={category.tint} size="tiny" />
          <span className="sidebar-family-name">{category.name}</span>
          <span className="sidebar-family-count">{count}</span>
        </Link>
        <button
          type="button"
          className="sidebar-fold"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`${open ? 'Replier' : 'Déplier'} ${category.name}`}
          onClick={onToggle}
        >
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} />
        </button>
      </div>
      {open && (
        <ul id={listId} className={`sidebar-tools tint-line-${category.tint}`}>
          {category.tools.slice(0, TOOLS_UNFOLDED).map((tool) => (
            <li key={tool.id}>
              {Catalog.isAvailable(tool) ? (
                <Link
                  to={tool.path}
                  className="sidebar-tool"
                  aria-current={pathname === tool.path ? 'page' : undefined}
                >
                  {tool.name}
                </Link>
              ) : (
                <span className="sidebar-tool is-soon">
                  {tool.name}
                  <span className="visually-hidden"> (bientôt)</span>
                </span>
              )}
            </li>
          ))}
          <li>
            <Link to={category.path} className="sidebar-tool sidebar-tool-all">
              Les {count} outils {category.name} →
            </Link>
          </li>
        </ul>
      )}
    </li>
  );
}

/**
 * The light sidebar of every page (new track): search, main pages, every family with its
 * first tools, a call to suggest a tool, settings and links. It stays on screen; only the
 * list of families scrolls (D-037).
 */
export function Sidebar({
  catalog,
  pathname,
  currentFamily,
  onOpenSearch,
  onCollapse,
}: SidebarProps): React.JSX.Element {
  /** Families the user folded or unfolded; the others follow the page shown. */
  const [folding, setFolding] = useState<ReadonlyMap<string, boolean>>(new Map());

  function isOpen(id: string): boolean {
    return folding.get(id) ?? id === currentFamily;
  }

  return (
    <aside id="barre-laterale" className="sidebar" aria-label="Barre latérale">
      <div className="sidebar-head">
        <Link to="/" className="brand" aria-label="zap, accueil">
          <ZapIcon size={30} />
          <span className="brand-name">zap</span>
        </Link>
        <button
          type="button"
          className="icon-button sidebar-collapse"
          aria-label="Replier la barre latérale"
          onClick={onCollapse}
        >
          <Icon name="panel" size={18} />
        </button>
      </div>
      <div role="search">
        {/* Looks like a field, opens the palette (D-033): typing on it starts the search. */}
        <button
          type="button"
          className="sidebar-search"
          aria-haspopup="dialog"
          onClick={() => {
            onOpenSearch('');
          }}
          onKeyDown={(event) => {
            const typed = event.key.length === 1 && !event.ctrlKey && !event.metaKey;
            if (typed && event.key !== ' ') {
              event.preventDefault();
              onOpenSearch(event.key);
            }
          }}
        >
          <Icon name="search" size={18} />
          <span className="sidebar-search-text">Chercher un outil</span>
          <span className="kbd" aria-hidden="true">
            Ctrl K
          </span>
        </button>
      </div>
      <nav aria-label="Principal" className="sidebar-nav">
        <NavItem to="/" icon="home" pathname={pathname}>
          Accueil
        </NavItem>
        <NavItem to={RECENTS_PATH} icon="clock" pathname={pathname}>
          Récents
        </NavItem>
        <NavItem to={FAVORITES_PATH} icon="star" pathname={pathname}>
          Favoris
        </NavItem>
      </nav>
      <nav aria-labelledby="sidebar-outils" className="sidebar-families">
        <p id="sidebar-outils" className="sidebar-label">
          Outils
        </p>
        <ul>
          {catalog.categories.map((category) => (
            <FamilyItem
              key={category.id}
              category={category}
              pathname={pathname}
              open={isOpen(category.id)}
              onToggle={() => {
                setFolding(new Map(folding).set(category.id, !isOpen(category.id)));
              }}
            />
          ))}
        </ul>
      </nav>
      <div className="sidebar-ask">
        <strong>Il te manque un outil ?</strong>
        <a className="btn btn-accent btn-small" href={`${REPOSITORY}/issues`}>
          Proposer un outil
        </a>
      </div>
      <NavItem to={SETTINGS_PATH} icon="sliders" pathname={pathname}>
        Paramètres
      </NavItem>
      <p className="sidebar-links">
        <Link to="/#a-propos">À propos</Link>
        <Link to={SHORTCUTS_PATH}>Raccourcis</Link>
        <a href={REPOSITORY}>Code source</a>
        <span>
          v{RELEASE.version} · {RELEASE.date}
        </span>
      </p>
    </aside>
  );
}
