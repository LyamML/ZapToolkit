import type { Ref } from 'react';

import { Icon, type IconName } from '../../ui/icons';
import { ZapIcon } from '../../ui/ZapIcon';
import type { Catalog } from '../catalog/Catalog';
import { useLocale } from '../i18n/LocaleContext';
import { useMessages } from '../i18n/translations';
import { Link } from '../router/Link';
import { FAVORITES_PATH, RECENTS_PATH, SETTINGS_PATH } from './paths';
import { RailTip } from './RailTip';
import { REPOSITORY } from './release';
import { sidebarMessages } from './sidebarMessages';

interface SidebarRailProps {
  readonly catalog: Catalog;
  readonly pathname: string;
  /** The family of the page shown, marked as the current page. */
  readonly currentFamily: string | undefined;
  readonly onOpenSearch: (initialQuery: string) => void;
  readonly onExpand: () => void;
  /** The expand button, so the sidebar can give it the focus once collapsed. */
  readonly toggleRef: Ref<HTMLButtonElement>;
}

function RailLink({
  to,
  icon,
  label,
  pathname,
}: {
  readonly to: string;
  readonly icon: IconName;
  readonly label: string;
  readonly pathname: string;
}): React.JSX.Element {
  return (
    <RailTip label={label}>
      <Link
        to={to}
        className="rail-item"
        aria-label={label}
        aria-current={pathname === to ? 'page' : undefined}
      >
        <Icon name={icon} size={18} />
      </Link>
    </RailTip>
  );
}

/**
 * The sidebar collapsed into a 64 px rail of icons (D-049, mock-up `sidebar-collapsed`):
 * logo, expand, search, main pages, the families (the only part that scrolls), suggest a
 * tool and settings. Every icon is named by its `aria-label` and shows it in a tooltip.
 * Families keep their tint at all times; About, Shortcuts and Source code stay in the
 * open sidebar.
 */
export function SidebarRail({
  catalog,
  pathname,
  currentFamily,
  onOpenSearch,
  onExpand,
  toggleRef,
}: SidebarRailProps): React.JSX.Element {
  const t = useMessages(sidebarMessages);
  const locale = useLocale();
  return (
    <>
      <RailTip label={t.home}>
        <Link to="/" className="rail-brand" aria-label={t.brand}>
          <ZapIcon size={30} />
        </Link>
      </RailTip>
      <RailTip label={t.expand}>
        <button
          ref={toggleRef}
          type="button"
          className="rail-item rail-toggle"
          aria-label={t.expand}
          aria-expanded={false}
          aria-controls="sidebar"
          onClick={onExpand}
        >
          <Icon name="panel" size={18} />
        </button>
      </RailTip>
      <div role="search">
        <RailTip label={t.search} shortcut="Ctrl K">
          <button
            type="button"
            className="rail-item rail-search"
            aria-label={t.search}
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+K"
            onClick={() => {
              onOpenSearch('');
            }}
          >
            <Icon name="search" size={18} />
          </button>
        </RailTip>
      </div>
      <hr className="rail-sep" />
      <nav aria-label={t.main} className="rail-group">
        <RailLink to="/" icon="home" label={t.home} pathname={pathname} />
        <RailLink to={RECENTS_PATH} icon="clock" label={t.recent} pathname={pathname} />
        <RailLink to={FAVORITES_PATH} icon="star" label={t.favorites} pathname={pathname} />
      </nav>
      <hr className="rail-sep" />
      <nav aria-label={t.tools} className="rail-families">
        <ul>
          {catalog.categories.map((category) => {
            const name = category.name[locale];
            // The family's own page, or the family of the tool shown.
            let current: 'page' | 'true' | undefined;
            if (pathname === category.path) {
              current = 'page';
            } else if (category.id === currentFamily) {
              current = 'true';
            }
            return (
              <li key={category.id}>
                <RailTip label={name}>
                  <Link
                    to={category.path}
                    className={`rail-item rail-family tint-${category.tint}`}
                    aria-label={name}
                    aria-current={current}
                  >
                    <Icon name={category.icon} size={18} />
                  </Link>
                </RailTip>
              </li>
            );
          })}
        </ul>
      </nav>
      <hr className="rail-sep" />
      <RailTip label={t.suggestTool}>
        <a className="rail-item rail-ask" href={`${REPOSITORY}/issues`} aria-label={t.suggestTool}>
          <Icon name="bulb" size={18} />
        </a>
      </RailTip>
      <RailLink to={SETTINGS_PATH} icon="sliders" label={t.settings} pathname={pathname} />
    </>
  );
}
