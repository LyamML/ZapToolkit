import { useEffect, useRef, type KeyboardEvent } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { UnitCatalog, type CategoryId } from '../../engines/units/UnitCatalog';
import { categoryTabId } from './categoryTab';
import { CategoryIcon } from './CategoryIcon';

interface CategoryBarProps {
  readonly current: CategoryId;
  readonly label: string;
  /** Id of the panel the tabs show. */
  readonly panelId: string;
  readonly onSelect: (category: CategoryId) => void;
}

const MOVES: Readonly<Record<string, (index: number, count: number) => number>> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_index, count) => count - 1,
};

/**
 * Variant A of the category choice (D-069 § 1, mock-up « choix de la catégorie »): a bar of
 * twelve tiles, icon above name, on one line; when the bar is narrower than its tiles it
 * scrolls sideways instead of wrapping. WAI-ARIA tabs with automatic activation: one tile in
 * the tab order, arrows, Home and End.
 */
export function CategoryBar({
  current,
  label,
  panelId,
  onSelect,
}: CategoryBarProps): React.JSX.Element {
  const locale = useLocale();
  const bar = useRef<HTMLDivElement>(null);
  const categories = UnitCatalog.categories;

  // The chosen tile stays in view when the bar scrolls (phone, narrow window).
  useEffect(() => {
    const tile = bar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (tile !== null && tile !== undefined && typeof tile.scrollIntoView === 'function') {
      tile.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }, [current]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    const move = MOVES[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const index = categories.findIndex((category) => category.id === current);
    const next = categories[move(index, categories.length)];
    if (next === undefined) return;
    onSelect(next.id);
    bar.current?.querySelector<HTMLElement>(`#${categoryTabId(next.id)}`)?.focus();
  }

  return (
    <div className="unit-bar" role="tablist" aria-label={label} ref={bar}>
      {categories.map((category) => {
        const selected = category.id === current;
        return (
          <button
            key={category.id}
            type="button"
            role="tab"
            id={categoryTabId(category.id)}
            className="unit-bar-tab"
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            onKeyDown={onKeyDown}
            onClick={() => {
              if (!selected) onSelect(category.id);
            }}
          >
            <CategoryIcon category={category.id} size={20} />
            {category.name[locale]}
          </button>
        );
      })}
    </div>
  );
}
