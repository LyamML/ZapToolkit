import { FavoriteToggle } from '../../app/favorites/FavoriteToggle';
import { useMessages } from '../../app/i18n/translations';
import { Link } from '../../app/router/Link';
import { Icon } from '../../ui/icons';
import { QR_CODES_ID } from './store';
import { texts } from './texts';

/** The dark band on top of the tool, in the "Everyday" family's colours. */
export function QrHeader(): React.JSX.Element {
  const t = useMessages(texts);
  return (
    <div className="tool-band">
      <svg className="tool-band-bolt" viewBox="20 12 52 68" aria-hidden="true">
        <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
      </svg>
      <div className="tool-band-inner">
        <nav aria-label={t.breadcrumb} className="tool-band-breadcrumb">
          <Link to="/">{t.home}</Link>
          <Icon name="chevron-right" size={14} />
          <Link to="/everyday">{t.family}</Link>
        </nav>
        <div className="tool-band-title">
          <span className="tool-band-icon qr-band-icon">
            <Icon name="qr" size={29} />
          </span>
          <div>
            <h1 className="display-title">{t.toolName}</h1>
            <p>{t.subtitle}</p>
          </div>
          <FavoriteToggle toolId={QR_CODES_ID} toolName={t.toolName} variant="band" />
        </div>
      </div>
    </div>
  );
}
