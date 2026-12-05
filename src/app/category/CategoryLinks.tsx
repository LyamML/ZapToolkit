import type { CatalogCategory } from '../catalog/Catalog';
import { useLocale } from '../i18n/LocaleContext';
import { ToolIcon } from '../home/ToolIcon';
import { Link } from '../router/Link';

/** Links to family pages (D-033 § 1: pages, not filters), the current one marked. */
export function CategoryLinks({
  categories,
  current,
}: {
  readonly categories: readonly CatalogCategory[];
  readonly current?: CatalogCategory;
}): React.JSX.Element {
  const locale = useLocale();
  return (
    <ul>
      {categories.map((category) => (
        <li key={category.id}>
          <Link
            to={category.path}
            className="cat-other"
            aria-current={category === current ? 'page' : undefined}
          >
            <ToolIcon icon={category.icon} tint={category.tint} size="tiny" />
            {category.name[locale]}
          </Link>
        </li>
      ))}
    </ul>
  );
}
