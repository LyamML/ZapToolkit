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
 * matched the filter in the
 * other language when neither shows it. A link with its star once built; a plain card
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
  const { tool, otherName } = match;
  const name = tool.name[locale];
  const nameId = `cat-card-${tool.id}-name`;
  const summaryId = `cat-card-${tool.id}-summary`;
  const content = (
    <>
      <ToolIcon icon={tool.icon} tint={category.tint} size="card" />
      <span className="cat-card-text">
        <strong id={nameId}>
          <Highlighted text={name} query={query} />
        </strong>
        <span id={summaryId}>
          <Highlighted text={tool.summary[locale]} query={query} />
        </span>
        {otherName !== undefined && (
          <span className="cat-card-alias">
            {t.also} <Highlighted text={otherName} query={query} />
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
      {/* Named by the tool's name alone; the sentence describes it. */}
      <Link
        to={tool.path}
        className="cat-card"
        aria-labelledby={nameId}
        aria-describedby={summaryId}
      >
        {content}
      </Link>
      <FavoriteToggle toolId={tool.id} toolName={name} variant="tile" />
    </li>
  );
}
