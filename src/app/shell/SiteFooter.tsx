import { ZapIcon } from '../../ui/ZapIcon';
import { Link } from '../router/Link';
import { SHORTCUTS_PATH } from './KeyboardShortcutsPage';

const REPOSITORY = 'https://github.com/LyamML/ZapToolkit';

/** Bottom of every page: who made the site, its source code and where to report a bug. */
export function SiteFooter(): React.JSX.Element {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <span className="site-footer-credit">
          <ZapIcon size={20} />
          <span>
            Zap, une boîte à outils faite par <a href="https://lyamml.fr">LyamML</a>.
          </span>
        </span>
        <a href={REPOSITORY}>Code source (MIT)</a>
        <Link to={SHORTCUTS_PATH}>Raccourcis clavier</Link>
        <a href={`${REPOSITORY}/issues`}>Signaler un problème</a>
      </div>
    </footer>
  );
}
