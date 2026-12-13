import type { CategoryId } from '../../engines/units/UnitCatalog';

/** Id of the tab of a category, for the panel's `aria-labelledby`. */
export function categoryTabId(category: CategoryId): string {
  return `unit-tab-${category}`;
}
