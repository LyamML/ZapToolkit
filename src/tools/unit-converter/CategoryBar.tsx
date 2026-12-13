import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { useMessages } from '../../app/i18n/translations';
import { Icon } from '../../ui/icons';
import { UnitCatalog, type CategoryId } from '../../engines/units/UnitCatalog';
import { categoryTabId } from './categoryTab';
import { CategoryIcon } from './CategoryIcon';
import { texts } from './texts';

/** Which sides of the bar hide tiles. */
interface Overflow {
  readonly before: boolean;
  readonly after: boolean;
}

/** Share of the visible width a press on a side button scrolls. */
const PAGE = 0.6;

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
 * scrolls sideways instead of wrapping, fades on the side where tiles hide and shows a button
 * there that scrolls (the mouse has no other way). WAI-ARIA tabs with automatic activation:
 * one tile in the tab order, arrows, Home and End; the side buttons stay out of the tab order.
 */
export function CategoryBar({
  current,
  label,
  panelId,
  onSelect,
}: CategoryBarProps): React.JSX.Element {
  const locale = useLocale();
  const t = useMessages(texts);
  const bar = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState<Overflow>({ before: false, after: false });
  const categories = UnitCatalog.categories;

  // Which sides hide tiles, on every scroll and every change of width.
  useEffect(() => {
    const element = bar.current;
    if (element === null) return undefined;
    const measure = (): void => {
      const before = element.scrollLeft > 1;
      const after = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      setOverflow((now) =>
        now.before === before && now.after === after ? now : { before, after },
      );
    };
    measure();
    element.addEventListener('scroll', measure, { passive: true });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined;
    observer?.observe(element);
    return () => {
      element.removeEventListener('scroll', measure);
      observer?.disconnect();
    };
  }, []);

  function scroll(direction: 1 | -1): void {
    const element = bar.current;
    if (element === null) return;
    element.scrollBy({ left: direction * element.clientWidth * PAGE, behavior: 'smooth' });
  }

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

  const sides = `${overflow.before ? ' is-more-before' : ''}${overflow.after ? ' is-more-after' : ''}`;
  return (
    <div className="unit-bar-frame">
      {overflow.before ? (
        <button
          type="button"
          className="unit-bar-more is-before"
          tabIndex={-1}
          aria-label={t.previousCategories}
          title={t.previousCategories}
          onClick={() => {
            scroll(-1);
          }}
        >
          <Icon name="chevron-left" size={18} />
        </button>
      ) : null}
      <div className={`unit-bar${sides}`} role="tablist" aria-label={label} ref={bar}>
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
      {overflow.after ? (
        <button
          type="button"
          className="unit-bar-more is-after"
          tabIndex={-1}
          aria-label={t.nextCategories}
          title={t.nextCategories}
          onClick={() => {
            scroll(1);
          }}
        >
          <Icon name="chevron-right" size={18} />
        </button>
      ) : null}
    </div>
  );
}
