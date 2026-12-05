import { Catalog, type CatalogCategory } from '../catalog/Catalog';
import type { ToolMatch } from '../catalog/ToolFilter';
import { FavoriteToggle } from '../favorites/FavoriteToggle';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';
import { ToolIcon } from '../home/ToolIcon';
import { Link } from '../router/Link';
import { Highlighted } from './Highlighted';

const messages = defineMessages({
  en: { also: 'Also:' },
  fr: { also: 'Aussi\u00a0:' },
});

/**
 * A tool in the grid of a family page (D-048): icon, name and sentence, the names that
 * matched the filter when neither shows it. A link with its star once built; a plain card
 * in the "Coming soon" section until then.
 */
export function CategoryToolCard({
  match,
  category,
  query,
}: {
  readonly match: ToolMatch;
  readonly category: CatalogCategory;
  readonly query: string;
}): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const { tool, also } = match;
  const name = tool.name[locale];
  const content = (
    <>
      <ToolIcon icon={tool.icon} tint={category.tint} size="card" />
      <span className="cat-card-text">
        <strong>
          <Highlighted text={name} query={query} />
        </strong>
        <span>
          <Highlighted text={tool.summary[locale]} query={query} />
        </span>
        {also.length > 0 && (
          <span className="cat-card-alias">
            {t.also}{' '}
            {also.map((other, index) => (
              <span key={other}>
                {index > 0 && ', '}
                <Highlighted text={other} query={query} />
              </span>
            ))}
          </span>
        )}
      </span>
    </>
  );
  if (!Catalog.isAvailable(tool)) {
    return <li className="cat-card is-soon">{content}</li>;
  }
  // The star sits next to the link, not inside it: a button cannot live in a link.
  return (
    <li className="cat-card-wrap">
      <Link to={tool.path} className="cat-card">
        {content}
      </Link>
      <FavoriteToggle toolId={tool.id} toolName={name} variant="tile" />
    </li>
  );
}
