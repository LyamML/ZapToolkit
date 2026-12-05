import type { CatalogCategory } from '../catalog/Catalog';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';
import { ToolIcon } from './ToolIcon';
import { ToolTile } from './ToolTiles';

const messages = defineMessages({
  en: { count: (count: number) => `${String(count)} ${count === 1 ? 'tool' : 'tools'}` },
  fr: { count: (count: number) => `${String(count)} ${count === 1 ? 'outil' : 'outils'}` },
});

/** The page of one family (D-033): every one of its tools, in the tiles of the home page. */
export function CategoryPage({
  category,
}: {
  readonly category: CatalogCategory;
}): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const count = category.tools.length;
  return (
    <div className="page page-wide category-page">
      <div className="category-page-head">
        <ToolIcon icon={category.icon} tint={category.tint} />
        <h1 className="display-title category-page-title">{category.name[locale]}</h1>
      </div>
      <p className="category-page-count">{t.count(count)}</p>
      <div className="tile-grid">
        {category.tools.map((tool) => (
          <ToolTile key={tool.id} tool={tool} category={category} />
        ))}
      </div>
    </div>
  );
}
