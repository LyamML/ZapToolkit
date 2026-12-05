import type { CatalogCategory, CatalogTool } from '../catalog/Catalog';
import { FavoriteToggle } from '../favorites/FavoriteToggle';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';
import { ToolIcon } from '../home/ToolIcon';
import { Link } from '../router/Link';
import { Icon } from '../../ui/icons';

/** At most this many large cards; the other built tools wait in the grid. */
const FEATURED_MAX = 3;

const messages = defineMessages({
  en: { featured: 'Featured', open: 'Open →' },
  fr: { featured: 'À la une', open: 'Ouvrir →' },
});

/**
 * The picture of a large card. Réorganiser PDF has its own (pages, one turned); the other
 * tools show their icon until theirs is drawn.
 */
function FeaturedArt({
  tool,
  category,
}: {
  readonly tool: CatalogTool;
  readonly category: CatalogCategory;
}): React.JSX.Element {
  const className = `feat-art tint-${category.tint}`;
  if (tool.id === 'pdf-organizer') {
    return (
      <span className={className} aria-hidden="true">
        <span className="feat-sheet">
          <i />
          <i />
          <i />
          <b>1</b>
        </span>
        <span className="feat-sheet is-turned">
          <i />
          <i />
          <b>2</b>
        </span>
        <span className="feat-sheet">
          <i />
          <i />
          <i />
          <b>3</b>
        </span>
        <span className="feat-turn">
          <Icon name="rotate" size={22} />
        </span>
      </span>
    );
  }
  return (
    <span className={className} aria-hidden="true">
      <span className="feat-mark">
        <Icon name={tool.icon} size={72} strokeWidth={1.4} />
      </span>
    </span>
  );
}

/**
 * "Featured" (D-048): the built tools of the family, in large cards. A family without one
 * has no such section; a single card takes the whole width.
 */
export function FeaturedTools({
  category,
  tools,
}: {
  readonly category: CatalogCategory;
  readonly tools: readonly (CatalogTool & { readonly path: string })[];
}): React.JSX.Element | null {
  const t = useMessages(messages);
  const locale = useLocale();
  if (tools.length === 0) {
    return null;
  }
  const shown = tools.slice(0, FEATURED_MAX);
  return (
    <section className="cat-section" aria-labelledby="cat-featured">
      <div className="cat-section-head">
        <h2 id="cat-featured">{t.featured}</h2>
      </div>
      <ul className={`feat-grid${shown.length === 1 ? ' is-single' : ''}`}>
        {shown.map((tool) => {
          const name = tool.name[locale];
          return (
            <li key={tool.id} className="feat-card-wrap">
              <Link
                to={tool.path}
                className="feat-card"
                aria-labelledby={`feat-${tool.id}-name`}
                aria-describedby={`feat-${tool.id}-summary`}
              >
                <FeaturedArt tool={tool} category={category} />
                <span className="feat-body">
                  <ToolIcon icon={tool.icon} tint={category.tint} size="card" />
                  <strong id={`feat-${tool.id}-name`}>{name}</strong>
                  <span id={`feat-${tool.id}-summary`}>{tool.summary[locale]}</span>
                  <span className="feat-open" aria-hidden="true">
                    {t.open}
                  </span>
                </span>
              </Link>
              <FavoriteToggle toolId={tool.id} toolName={name} variant="tile" />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
