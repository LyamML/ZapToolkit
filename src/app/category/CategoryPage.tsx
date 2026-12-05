import { useMemo, useState } from 'react';

import { Icon } from '../../ui/icons';
import { Catalog, type CatalogCategory } from '../catalog/Catalog';
import { ToolFilter, sortTools, type ToolOrder } from '../catalog/ToolFilter';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';
import type { LocalHistory } from '../local/LocalHistory';
import { useStore } from '../local/useStore';
import { CategoryLinks } from './CategoryLinks';
import { CategoryToolCard } from './CategoryToolCard';
import { FeaturedTools } from './FeaturedTools';
import { inSentence } from './inSentence';
import { ToolFilterField } from './ToolFilterField';

const messages = defineMessages({
  en: {
    all: (title: string) => `All ${inSentence(title)}`,
    sort: 'Sort',
    orders: { recommended: 'Recommended', 'a-z': 'A–Z', recent: 'Recent' },
    result: (shown: number, total: number) => `${String(shown)} of ${String(total)} tools`,
    none: 'No tool matches.',
    soon: 'Coming soon',
    categories: 'Categories',
    others: 'Other categories',
  },
  fr: {
    all: (title: string) => `Tous les ${inSentence(title)}`,
    sort: 'Trier',
    orders: { recommended: 'Conseillé', 'a-z': 'A–Z', recent: 'Récents' },
    result: (shown: number, total: number) =>
      `${String(shown)} ${shown === 1 ? 'outil' : 'outils'} sur ${String(total)}`,
    none: 'Aucun outil ne correspond.',
    soon: 'Bientôt',
    categories: 'Catégories',
    others: 'Autres catégories',
  },
});

const ORDERS: readonly ToolOrder[] = ['recommended', 'a-z', 'recent'];

interface CategoryPageProps {
  readonly category: CatalogCategory;
  /** For the links to the other families. */
  readonly catalog: Catalog;
  /** For the "Recent" order. */
  readonly history: LocalHistory;
}

/**
 * The page of one family (D-033, D-048), after Jellykit's: a tinted band, the built tools
 * featured, every tool with a filter and a sort, those to come folded under "Coming soon",
 * then links to the other families.
 */
export function CategoryPage({ category, catalog, history }: CategoryPageProps): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<ToolOrder>('recommended');
  const [soonOpen, setSoonOpen] = useState(false);
  const recentTools = useStore(history, () => history.tools.list());
  const filter = useMemo(() => new ToolFilter(category.tools), [category]);
  const recent = useMemo(() => recentTools.map((entry) => entry.tool), [recentTools]);

  const built = category.tools.filter((tool) => Catalog.isAvailable(tool));
  const matches = sortTools(filter.match(query, locale), order, locale, recent);
  const builtMatches = matches.filter(({ tool }) => Catalog.isAvailable(tool));
  const soonMatches = matches.filter(({ tool }) => !Catalog.isAvailable(tool));
  const filtering = query.trim() !== '';
  const total = category.tools.length;

  function changeQuery(value: string): void {
    setQuery(value);
    // A match among the tools to come must not stay hidden in the folded section: open it
    // when such matches appear, but leave it closed if the user folded it since.
    const hadSoonMatches = filtering && soonMatches.length > 0;
    const hasSoonMatches =
      value.trim() !== '' &&
      filter.match(value, locale).some(({ tool }) => !Catalog.isAvailable(tool));
    if (hasSoonMatches && !hadSoonMatches) {
      setSoonOpen(true);
    }
  }

  let result = '';
  if (filtering) {
    result = matches.length === 0 ? t.none : t.result(matches.length, total);
  }

  return (
    <div className={filtering ? 'cat is-filtering' : 'cat'}>
      <nav className="cat-strip" aria-label={t.categories}>
        <CategoryLinks categories={catalog.categories} current={category} />
      </nav>

      <header className={`cat-hero tint-${category.tint}`}>
        <span className="cat-hero-mark" aria-hidden="true">
          <Icon name={category.icon} size={190} strokeWidth={1.4} />
        </span>
        <h1 className="display-title">{category.title[locale]}</h1>
        <p>{category.summary[locale]}</p>
      </header>

      <FeaturedTools category={category} tools={built} />

      <section className="cat-section" aria-labelledby="cat-all">
        <div className="cat-section-head">
          <h2 id="cat-all">{t.all(category.title[locale])}</h2>
          <ToolFilterField value={query} count={total} onChange={changeQuery} />
        </div>
        <div className="cat-sort" role="group" aria-label={t.sort}>
          <span className="cat-sort-label" aria-hidden="true">
            {t.sort}
          </span>
          {ORDERS.map((choice) => (
            <button
              key={choice}
              type="button"
              className="cat-chip"
              aria-pressed={order === choice}
              onClick={() => {
                setOrder(choice);
              }}
            >
              {t.orders[choice]}
            </button>
          ))}
        </div>
        {builtMatches.length > 0 && (
          <ul className="cat-grid">
            {builtMatches.map((match) => (
              <CategoryToolCard
                key={match.tool.id}
                match={match}
                category={category}
                query={query}
              />
            ))}
          </ul>
        )}

        {soonMatches.length > 0 && (
          <section className="cat-soon" aria-labelledby="cat-soon-title">
            <h3 id="cat-soon-title">
              <button
                type="button"
                className="cat-soon-toggle"
                aria-expanded={soonOpen}
                aria-controls="cat-soon-list"
                onClick={() => {
                  setSoonOpen(!soonOpen);
                }}
              >
                <Icon name={soonOpen ? 'chevron-up' : 'chevron-down'} size={18} />
                {t.soon}
              </button>
            </h3>
            <ul id="cat-soon-list" className="cat-grid cat-grid-soon" hidden={!soonOpen}>
              {soonOpen &&
                soonMatches.map((match) => (
                  <CategoryToolCard
                    key={match.tool.id}
                    match={match}
                    category={category}
                    query={query}
                  />
                ))}
            </ul>
          </section>
        )}
        <p className="cat-result" role="status">
          {result}
        </p>
      </section>

      <nav className="cat-others" aria-labelledby="cat-others-title">
        <h2 className="cat-others-label" id="cat-others-title">
          {t.others}
        </h2>
        <CategoryLinks categories={catalog.categories.filter((other) => other !== category)} />
      </nav>
    </div>
  );
}
